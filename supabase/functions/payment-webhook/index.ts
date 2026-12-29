import { adminClient, requireEnv } from "../_shared/admin.ts";
import { withCors } from "../_shared/http.ts";
import { webhookHandler } from "../_shared/payments.ts";

Deno.serve(withCors(webhookHandler({
  admin: adminClient(),
  webhookSecret: requireEnv("RAZORPAY_WEBHOOK_SECRET"),
})));
