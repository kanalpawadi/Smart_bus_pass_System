import type { PGlite } from "@electric-sql/pglite";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { openDatabase } from "../src/database.ts";
import { createDemoUsers, DEMO_PASSWORD } from "../src/demo-users.ts";
import { type LocalBackend, startServer } from "../src/server.ts";

export interface World {
  db: PGlite;
  backend: LocalBackend;
  student: SupabaseClient;
  student2: SupabaseClient;
  faculty: SupabaseClient;
  conductor: SupabaseClient;
  admin: SupabaseClient;
  anon: SupabaseClient;
  service: SupabaseClient;
}

export async function createWorld(): Promise<World> {
  const { db } = await openDatabase();
  const backend = await startServer(db, 0);
  await createDemoUsers(db, backend.auth);
  const client = (key: string) => createClient(backend.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = async (name: string) => {
    const c = client(backend.anonKey);
    const { error } = await c.auth.signInWithPassword({ email: `${name}@demo.test`, password: DEMO_PASSWORD });
    if (error) throw error;
    return c;
  };
  return {
    db, backend, anon: client(backend.anonKey), service: client(backend.serviceKey),
    student: await signIn("student"), student2: await signIn("student2"), faculty: await signIn("faculty"),
    conductor: await signIn("conductor"), admin: await signIn("admin"),
  };
}

export async function route(world: World, code: string) {
  const { data, error } = await world.admin.from("routes").select("id, stops(id), fees(duration_months, amount_paise)").eq("code", code).single();
  if (error) throw error;
  return data as unknown as { id: string; stops: { id: string }[]; fees: { duration_months: number; amount_paise: number }[] };
}

export async function submit(world: World, who: SupabaseClient, code = "NCL", months = 1) {
  const r = await route(world, code);
  return who.rpc("submit_application", { p_route_id: r.id, p_stop_id: r.stops[0].id, p_duration_months: months });
}

/** Takes a student from nothing to an issued pass, through the public endpoints. */
export async function buyPass(world: World, who: SupabaseClient, months = 1) {
  const { data: app, error } = await submit(world, who, "NCL", months);
  if (error) throw error;
  const review = await world.admin.rpc("review_application", { p_application_id: app.id, p_status: "approved" });
  if (review.error) throw review.error;
  const { data: order, error: orderError } = await who.functions.invoke("payment-create-order", { body: { application_id: app.id } });
  if (orderError) throw orderError;
  const paid = await (await fetch(`${world.backend.url}/local/pay`, { method: "POST", body: JSON.stringify({ order_id: order.order_id }) })).json();
  const body = { order_id: paid.razorpay_order_id, payment_id: paid.razorpay_payment_id, signature: paid.razorpay_signature };
  const { data: verified, error: verifyError } = await who.functions.invoke("payment-verify", { body });
  if (verifyError) throw verifyError;
  const { data: pass } = await who.from("passes").select("*").eq("id", verified.pass_id).single();
  return { app, order, body, pass };
}
