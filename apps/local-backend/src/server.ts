import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { createOrderHandler, verifyPaymentHandler, webhookHandler } from "../../../supabase/functions/_shared/payments.ts";
import { hmacHex } from "../../../supabase/functions/_shared/razorpay.ts";
import { Auth } from "./auth.ts";
import { ApiError, handleRest } from "./rest.ts";

// This server only listens on this computer, so its secrets protect nothing.
const JWT_SECRET = "local-demo-only";
const RAZORPAY_SECRET = "local-razorpay-secret";
const WEBHOOK_SECRET = "local-webhook-secret";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*, authorization",
  "access-control-allow-methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
  "access-control-expose-headers": "*",
};

export interface LocalBackend {
  url: string;
  anonKey: string;
  serviceKey: string;
  auth: Auth;
  close: () => Promise<void>;
}

export async function startServer(db: PGlite, port: number): Promise<LocalBackend> {
  const auth = new Auth(db, JWT_SECRET);
  const anonKey = auth.sign({ role: "anon" });
  const serviceKey = auth.sign({ role: "service_role" });
  let origin = "";
  let functions: Record<string, (req: Request) => Promise<Response>> = {};

  const webhook = async (event: string, payment: object) => {
    const body = JSON.stringify({ event, payload: { payment: { entity: payment } } });
    const res = await functions["payment-webhook"](new Request(`${origin}/`, {
      method: "POST", body, headers: { "x-razorpay-signature": await hmacHex(body, WEBHOOK_SECRET) },
    }));
    if (!res.ok) throw new Error(`Webhook failed: ${await res.text()}`);
  };

  async function route(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const [, area, version, ...rest] = url.pathname.split("/");
    const target = rest.join("/");
    if (req.method === "OPTIONS") return new Response(null, { status: 204 });
    if (area === "auth" && version === "v1") return auth.handle(req, target, url.searchParams, origin);
    if (area === "rest" && version === "v1") return handleRest(db, auth.claims(req), req, target, url.searchParams);
    if (area === "functions" && version === "v1" && functions[target]) return functions[target](req);
    if (url.pathname === "/checkout.js") {
      const source = readFileSync(path.join(import.meta.dirname, "checkout.js"), "utf8").replace("__ORIGIN__", origin);
      return new Response(source, { headers: { "content-type": "text/javascript; charset=utf-8" } });
    }
    if (url.pathname === "/local/pay" || url.pathname === "/local/fail") {
      const { order_id } = await req.json();
      const id = `pay_local_${randomUUID().slice(0, 14)}`;
      if (url.pathname === "/local/fail") {
        await webhook("payment.failed", { id, order_id });
        return Response.json({});
      }
      return Response.json({
        razorpay_order_id: order_id, razorpay_payment_id: id,
        razorpay_signature: await hmacHex(`${order_id}|${id}`, RAZORPAY_SECRET),
      });
    }
    throw new ApiError(404, "not_found", `No such endpoint: ${url.pathname}`);
  }

  const server = createServer(async (incoming, outgoing) => {
    let res: Response;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const hasBody = !["GET", "HEAD"].includes(incoming.method!) && chunks.length > 0;
      res = await route(new Request(origin + incoming.url, {
        method: incoming.method,
        headers: Object.entries(incoming.headers).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : [])),
        body: hasBody ? Buffer.concat(chunks) : undefined,
      }));
    } catch (err) {
      const e = err as { status?: number; code?: string; message: string };
      const status = e.status ?? (e.code === "42501" ? 403 : e.code === "23505" || e.code === "23503" ? 409 : e.code ? 400 : 500);
      if (status === 500) console.error(err);
      res = Response.json({ code: e.code, message: e.message, error_code: e.code, msg: e.message, details: null, hint: null }, { status });
    }
    outgoing.writeHead(res.status, { ...Object.fromEntries(res.headers), ...CORS });
    outgoing.end(Buffer.from(await res.arrayBuffer()));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const admin = createClient(origin, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  functions = {
    "payment-create-order": createOrderHandler({
      admin, keyId: "rzp_local_demo",
      createOrder: async ({ amount }) => ({ id: `order_local_${randomUUID().slice(0, 14)}`, amount, currency: "INR" }),
    }),
    "payment-verify": verifyPaymentHandler({ admin, keySecret: RAZORPAY_SECRET }),
    "payment-webhook": webhookHandler({ admin, webhookSecret: WEBHOOK_SECRET }),
  };

  return {
    url: origin, anonKey, serviceKey, auth,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}
