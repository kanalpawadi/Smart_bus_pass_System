import { adminClient, requireEnv } from "../_shared/admin.ts";
import { withCors } from "../_shared/http.ts";
import { createOrderHandler } from "../_shared/payments.ts";
import { razorpayOrders } from "../_shared/razorpay.ts";

const keyId = requireEnv("RAZORPAY_KEY_ID");

Deno.serve(withCors(createOrderHandler({
  admin: adminClient(),
  keyId,
  createOrder: razorpayOrders(keyId, requireEnv("RAZORPAY_KEY_SECRET")),
})));
