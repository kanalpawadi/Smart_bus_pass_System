// The part of PostgREST's query language that the web app uses. Anything else is
// refused with an error, so an unsupported query cannot quietly return wrong rows.
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { asCaller, type Claims } from "./database.ts";

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const ident = (name: string) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new ApiError(400, "PGRST100", `Unsupported identifier: ${name}`);
  return `"${name}"`;
};
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;

function splitTop(input: string): string[] {
  const parts: string[] = [];
  let depth = 0, quoted = false, current = "";
  for (const ch of input) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === "(") depth++;
    if (!quoted && ch === ")") depth--;
    if (ch === "," && depth === 0 && !quoted) { parts.push(current); current = ""; }
    else current += ch;
  }
  if (current) parts.push(current);
  return parts.map((p) => p.trim());
}

interface ForeignKey { from: string; column: string; to: string }

async function foreignKeys(tx: Transaction): Promise<ForeignKey[]> {
  const { rows } = await tx.query<ForeignKey>(`
    select c.conrelid::regclass::text as "from", a.attname as "column", c.confrelid::regclass::text as "to"
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace`);
  const bare = (name: string) => name.replace(/^public\./, "");
  return rows.map((r) => ({ ...r, from: bare(r.from), to: bare(r.to) }));
}

/** Builds the select list for "*, routes(name), student:profiles!student_id(first_name)". */
function selectList(table: string, alias: string, select: string, fks: ForeignKey[]): string {
  return splitTop(select || "*").map((item, i) => {
    const embed = /^(?:(\w+):)?(\w+)(?:!(\w+))?\((.*)\)$/s.exec(item);
    if (!embed) return item === "*" ? `${alias}.*` : `${alias}.${ident(item)}`;
    const [, name, target, hint, inner] = embed;
    const matches = fks.filter((fk) =>
      (fk.from === table && fk.to === target) || (fk.from === target && fk.to === table)
    ).filter((fk) => !hint || fk.column === hint);
    if (matches.length !== 1) {
      throw new ApiError(matches.length ? 300 : 400, matches.length ? "PGRST201" : "PGRST200",
        `${matches.length ? "More than one" : "No"} relationship between ${table} and ${target}`);
    }
    const fk = matches[0];
    const sub = `${alias}_${i}`;
    const columns = selectList(target, sub, inner, fks);
    const query = fk.from === table && fk.to === target
      ? `(select to_json(x) from (select ${columns} from public.${ident(target)} ${sub} where ${sub}.id = ${alias}.${ident(fk.column)}) x)`
      : `(select coalesce(json_agg(x), '[]') from (select ${columns} from public.${ident(target)} ${sub} where ${sub}.${ident(fk.column)} = ${alias}.id) x)`;
    return `${query} as ${ident(name ?? target)}`;
  }).join(", ");
}

const OPERATORS: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

function condition(alias: string, column: string, expression: string): string {
  const dot = expression.indexOf(".");
  const op = expression.slice(0, dot);
  const value = expression.slice(dot + 1);
  const col = `${alias}.${ident(column)}`;
  if (OPERATORS[op]) return `${col} ${OPERATORS[op]} ${literal(value)}`;
  if (op === "ilike") return `${col} ilike ${literal(value.replace(/\*/g, "%"))}`;
  if (op === "is" && ["null", "true", "false"].includes(value)) return `${col} is ${value}`;
  if (op === "in") {
    const items = splitTop(value.slice(1, -1)).map((v) => literal(v.replace(/^"|"$/g, "")));
    return items.length ? `${col} in (${items.join(", ")})` : "false";
  }
  throw new ApiError(400, "PGRST100", `Unsupported filter: ${expression}`);
}

function where(alias: string, params: URLSearchParams): string {
  const conditions: string[] = [];
  for (const [key, value] of params) {
    if (["select", "order", "limit", "offset", "columns"].includes(key)) continue;
    if (key === "or") {
      const any = splitTop(value.slice(1, -1)).map((part) => {
        const dot = part.indexOf(".");
        return condition(alias, part.slice(0, dot), part.slice(dot + 1));
      });
      conditions.push(`(${any.join(" or ")})`);
    } else conditions.push(condition(alias, key, value));
  }
  return conditions.length ? ` where ${conditions.join(" and ")}` : "";
}

function orderBy(alias: string, order: string | null): string {
  if (!order) return "";
  return " order by " + splitTop(order).map((term) => {
    const [column, ...mods] = term.split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullslast") ? " nulls last" : mods.includes("nullsfirst") ? " nulls first" : "";
    return `${alias}.${ident(column)} ${dir}${nulls}`;
  }).join(", ");
}

const MAX_ROWS = 1000; // Supabase's default cap

export async function handleRest(db: PGlite, claims: Claims, req: Request, target: string, params: URLSearchParams): Promise<Response> {
  const wantsObject = (req.headers.get("accept") ?? "").includes("vnd.pgrst.object+json");
  const prefer = req.headers.get("prefer") ?? "";
  const headers: Record<string, string> = { "content-type": "application/json" };

  return asCaller(db, claims, async (tx) => {
    if (target.startsWith("rpc/")) return callFunction(tx, target.slice(4), await req.text(), wantsObject);

    const table = ident(target);
    const fks = await foreignKeys(tx);
    const columns = selectList(target, "t", params.get("select") ?? "*", fks);
    let rows: unknown[] = [];

    if (req.method === "GET" || req.method === "HEAD") {
      const filter = where("t", params);
      const limit = Math.min(Number(params.get("limit") ?? MAX_ROWS), MAX_ROWS);
      const offset = Number(params.get("offset") ?? 0);
      if (req.method === "GET") {
        const { rows: found } = await tx.query<{ row: unknown }>(
          `select to_json(q) as row from (select ${columns} from public.${table} t${filter}${orderBy("t", params.get("order"))} limit ${limit} offset ${offset}) q`);
        rows = found.map((r) => r.row);
      }
      let total = "*";
      if (prefer.includes("count=exact")) {
        const { rows: [c] } = await tx.query<{ n: number }>(`select count(*)::int as n from public.${table} t${filter}`);
        total = String(c.n);
      }
      headers["content-range"] = `${rows.length ? `${offset}-${offset + rows.length - 1}` : "*"}/${total}`;
      if (req.method === "HEAD") return new Response(null, { headers });
    } else {
      const returning = prefer.includes("return=representation");
      const filter = where("t", params);
      let statement: string;
      if (req.method === "DELETE") {
        if (!filter) throw new ApiError(400, "21000", "DELETE requires a WHERE clause");
        statement = `delete from public.${table} t${filter}`;
      } else {
        const body = await req.json();
        const records: Record<string, unknown>[] = Array.isArray(body) ? body : [body];
        const cols = Object.keys(records[0]).map(ident);
        const source = `json_populate_recordset(null::public.${table}, ${literal(JSON.stringify(records))}::json)`;
        if (req.method === "POST") {
          statement = `insert into public.${table} as t (${cols.join(", ")}) select ${cols.join(", ")} from ${source}`;
        } else {
          if (!filter) throw new ApiError(400, "21000", "UPDATE requires a WHERE clause");
          statement = `update public.${table} t set ${cols.map((c) => `${c} = s.${c}`).join(", ")} from ${source} s${filter}`;
        }
      }
      if (returning) {
        const { rows: changed } = await tx.query<{ row: unknown }>(`${statement} returning to_json(t) as row`);
        rows = changed.map((r) => r.row);
      } else {
        await tx.query(statement);
        return new Response(null, { status: 204 });
      }
    }

    if (wantsObject) {
      if (rows.length !== 1) throw new ApiError(406, "PGRST116", `Expected one row, found ${rows.length}`);
      return new Response(JSON.stringify(rows[0]), { headers });
    }
    return new Response(JSON.stringify(rows), { headers });
  });
}

async function callFunction(tx: Transaction, name: string, body: string, wantsObject: boolean): Promise<Response> {
  const { rows: [fn] } = await tx.query<{ set: boolean; void: boolean }>(
    `select proretset as "set", prorettype = 'void'::regtype as "void" from pg_catalog.pg_proc
     where pronamespace = 'public'::regnamespace and proname = $1`, [name]);
  if (!fn) throw new ApiError(404, "PGRST202", `Could not find the function public.${name}`);
  const args = Object.entries(body ? JSON.parse(body) as Record<string, unknown> : {}).map(([key, value]) =>
    `${ident(key)} => ${value === null ? "null" : literal(typeof value === "object" ? JSON.stringify(value) : String(value))}`);
  const call = `public.${ident(name)}(${args.join(", ")})`;
  if (fn.void) {
    await tx.query(`select ${call}`);
    return new Response(null, { status: 204 });
  }
  const { rows } = await tx.query<{ row: unknown }>(`select to_json(f) as row from ${call} f`);
  const result = fn.set && !wantsObject ? rows.map((r) => r.row) : rows[0]?.row ?? null;
  return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
}
