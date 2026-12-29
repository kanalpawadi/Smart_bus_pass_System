import { adminClient, requireEnv } from "../_shared/admin.ts";
import { withCors } from "../_shared/http.ts";
import { verifyPaymentHandler } from "../_shared/payments.ts";

Deno.serve(withCors(verifyPaymentHandler({
  admin: adminClient(),
  keySecret: requireEnv("RAZORPAY_KEY_SECRET"),
})));
