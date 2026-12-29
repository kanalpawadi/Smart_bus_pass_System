// The Supabase Auth endpoints the web app uses: sign-up, sign-in, refresh, password change and recovery.
import type { PGlite } from "@electric-sql/pglite";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { Claims } from "./database.ts";
import { ApiError } from "./rest.ts";

const TOKEN_SECONDS = 3600;

interface UserRow { id: string; email: string; encrypted_password: string; raw_user_meta_data: object; created_at: Date }

function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}
function passwordMatches(password: string, stored: string): boolean {
  return timingSafeEqual(Buffer.from(hashPassword(password, stored.split(":")[0])), Buffer.from(stored));
}

const publicUser = (u: UserRow) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
  user_metadata: u.raw_user_meta_data, app_metadata: { provider: "email" }, identities: [{ id: u.id }],
  created_at: u.created_at,
});

export class Auth {
  private db: PGlite;
  private secret: string;
  /** Refresh tokens and recovery codes. Lost on restart, which only means signing in again. */
  private refreshTokens = new Map<string, string>();
  private codes = new Map<string, string>();

  constructor(db: PGlite, secret: string) {
    this.db = db;
    this.secret = secret;
  }

  sign(claims: Record<string, unknown>): string {
    const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const body = `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}`;
    return `${body}.${createHmac("sha256", this.secret).update(body).digest("base64url")}`;
  }

  /** Reads the caller from the request, like Supabase's gateway does. */
  claims(req: Request): Claims {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "") || req.headers.get("apikey") || "";
    const [head, payload, signature] = token.split(".");
    if (!signature) return { role: "anon" };
    const expected = createHmac("sha256", this.secret).update(`${head}.${payload}`).digest("base64url");
    const claims = expected === signature ? JSON.parse(Buffer.from(payload, "base64url").toString()) : null;
    if (!claims || (claims.exp && claims.exp < Date.now() / 1000)) throw new ApiError(401, "PGRST301", "JWT expired or invalid");
    return claims;
  }

  async createUser(email: string, password: string, metadata: object): Promise<UserRow> {
    if (typeof password !== "string" || password.length < 8) throw new ApiError(422, "weak_password", "Password should be at least 8 characters");
    const { rows } = await this.db.query<UserRow>(
      `insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3)
       on conflict (email) do nothing returning *`,
      [email.trim().toLowerCase(), hashPassword(password), metadata]);
    if (!rows[0]) throw new ApiError(422, "user_already_exists", "User already registered");
    return rows[0];
  }

  private session(user: UserRow) {
    const expires_at = Math.floor(Date.now() / 1000) + TOKEN_SECONDS;
    const refresh_token = randomUUID();
    this.refreshTokens.set(refresh_token, user.id);
    return {
      access_token: this.sign({ sub: user.id, role: "authenticated", aud: "authenticated", email: user.email, exp: expires_at }),
      token_type: "bearer", expires_in: TOKEN_SECONDS, expires_at, refresh_token, user: publicUser(user),
    };
  }

  private async find(column: "id" | "email", value: string): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>(`select * from auth.users where ${column} = $1`, [value]);
    return rows[0];
  }

  async handle(req: Request, route: string, params: URLSearchParams, origin: string): Promise<Response> {
    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));

    if (route === "signup") return Response.json(this.session(await this.createUser(body.email, body.password, body.data ?? {})));

    if (route === "token") {
      const grant = params.get("grant_type");
      if (grant === "password") {
        const user = await this.find("email", String(body.email).trim().toLowerCase());
        if (!user || !passwordMatches(String(body.password), user.encrypted_password)) {
          throw new ApiError(400, "invalid_credentials", "Invalid login credentials");
        }
        return Response.json(this.session(user));
      }
      const store = grant === "refresh_token" ? this.refreshTokens : this.codes;
      const key = grant === "refresh_token" ? body.refresh_token : body.auth_code;
      const user = store.has(key) ? await this.find("id", store.get(key)!) : undefined;
      store.delete(key);
      if (!user) throw new ApiError(400, "refresh_token_not_found", "Invalid Refresh Token");
      return Response.json(this.session(user));
    }

    if (route === "logout") return new Response(null, { status: 204 });

    if (route === "recover") {
      const user = await this.find("email", String(body.email).trim().toLowerCase());
      if (user) {
        const code = randomUUID();
        this.codes.set(code, user.id);
        const link = `${origin}/auth/v1/verify?code=${code}&redirect_to=${encodeURIComponent(params.get("redirect_to") ?? "")}`;
        console.log(`\nPassword reset link for ${user.email} (a real project would email this):\n${link}\n`);
      }
      return Response.json({});
    }

    if (route === "verify") {
      const to = new URL(params.get("redirect_to") || "http://localhost:5173/reset-password");
      if (!["localhost", "127.0.0.1"].includes(to.hostname)) throw new ApiError(400, "validation_failed", "Redirect not allowed");
      to.searchParams.set("code", params.get("code") ?? "");
      return Response.redirect(to.toString(), 303);
    }

    if (route === "user") {
      const { sub } = this.claims(req);
      const user = sub ? await this.find("id", sub) : undefined;
      if (!user) throw new ApiError(401, "no_authorization", "Not signed in");
      if (req.method === "PUT" && body.password) {
        if (body.password.length < 8) throw new ApiError(422, "weak_password", "Password should be at least 8 characters");
        await this.db.query("update auth.users set encrypted_password = $1 where id = $2", [hashPassword(body.password), user.id]);
      }
      return Response.json(publicUser(user));
    }
    throw new ApiError(404, "not_found", `Unsupported auth endpoint: ${route}`);
  }
}
