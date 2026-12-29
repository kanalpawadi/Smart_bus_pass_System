// Runs the daily pass maintenance. Only needed where pg_cron is not available: call it
// once a day with the header "x-cron-secret".
import { adminClient, requireEnv } from "../_shared/admin.ts";
import { json, withCors } from "../_shared/http.ts";

Deno.serve(withCors(async (req) => {
  if (req.headers.get("x-cron-secret") !== requireEnv("CRON_SECRET")) return json({ error: "Forbidden" }, 403);
  const { data, error } = await adminClient().rpc("run_pass_maintenance");
  if (error) throw error;
  return json(data);
}));
