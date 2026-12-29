// Postgres in-process (PGlite), prepared like a Supabase project: the same roles,
// auth.users and auth.uid(), then the real migrations and seed from /supabase.
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SUPABASE_DIR = path.resolve(import.meta.dirname, "../../../supabase");

const BOOTSTRAP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    encrypted_password text not null,
    raw_user_meta_data jsonb not null default '{}',
    created_at timestamptz not null default now()
  );
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select auth.jwt() ->> 'role' $$;
`;

export interface Claims {
  role: "anon" | "authenticated" | "service_role";
  sub?: string;
}

/** Opens the database, creating it on first use. Without a directory it lives in memory. */
export async function openDatabase(dataDir?: string): Promise<{ db: PGlite; created: boolean }> {
  const db = await PGlite.create({ dataDir, extensions: { pgcrypto } });
  const { rows } = await db.query("select 1 from pg_namespace where nspname = 'auth'");
  if (rows.length) return { db, created: false };

  await db.transaction(async (tx) => {
    await tx.exec(BOOTSTRAP);
    const dir = path.join(SUPABASE_DIR, "migrations");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await tx.exec(readFileSync(path.join(dir, file), "utf8"));
    }
    await tx.exec(readFileSync(path.join(SUPABASE_DIR, "seed.sql"), "utf8"));
  });
  return { db, created: true };
}

/** Runs work the way Supabase's API does: as the caller's role, with row-level security on. */
export function asCaller<T>(db: PGlite, claims: Claims, work: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${claims.role}`);
    return work(tx);
  }) as Promise<T>;
}
