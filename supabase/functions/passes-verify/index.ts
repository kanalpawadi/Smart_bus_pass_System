// Verifies a pass for a scanner that is not the web app, such as a handheld device.
// The web app calls the verify_pass database function directly. This runs with the
// caller's own token, so the same staff-only rule applies.
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "../_shared/admin.ts";
import { json, withCors } from "../_shared/http.ts";

Deno.serve(withCors(async (req) => {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== "string" || !token) return json({ error: "token is required" }, 400);
  const supabase = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.rpc("verify_pass", { p_code: token });
  if (error) return json({ error: error.message }, error.code === "42501" ? 403 : 400);
  return json(data);
}));
