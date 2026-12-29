// The payment endpoints, written against plain Request/Response so that the edge
// functions, the local backend and the tests all run the same code.
import type { SupabaseClient } from "@supabase/supabase-js";
import { json } from "./http.ts";
import { type CreateRazorpayOrder, signatureMatches } from "./razorpay.ts";

/** Raised by our own database functions, so the message is written for the user. */
const RAISED = "P0001";

export function createOrderHandler(deps: { admin: SupabaseClient; keyId: string; createOrder: CreateRazorpayOrder }) {
  return async (req: Request): Promise<Response> => {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
    const { data: auth } = await deps.admin.auth.getUser(token);
    if (!auth?.user) return json({ error: "Please sign in again" }, 401);

    const { application_id } = await req.json().catch(() => ({}));
    if (typeof application_id !== "string") return json({ error: "application_id is required" }, 400);

    // The amount comes from the application, never from the browser.
    const { data: application, error } = await deps.admin
      .rpc("prepare_payment", { p_application_id: application_id, p_student_id: auth.user.id });
    if (error) {
      if (error.code === RAISED) return json({ error: error.message }, 400);
      throw error;
    }

    // An order stays payable after a cancelled or failed attempt, so use it again.
    const { data: open, error: openError } = await deps.admin
      .from("payments")
      .select("razorpay_order_id")
      .eq("application_id", application_id)
      .eq("amount_paise", application.fee_paise)
      .in("status", ["pending", "failed"])
      .order("created_at", { ascending: false })
      .limit(1);
    if (openError) throw openError;

    let orderId: string | undefined = open?.[0]?.razorpay_order_id;
    if (!orderId) {
      const order = await deps.createOrder({
        amount: application.fee_paise,
        receipt: application_id, // Razorpay allows 40 characters; a UUID has 36
        applicationId: application_id,
      });
      orderId = order.id;
      const { error: insertError } = await deps.admin
        .from("payments")
        .insert({ application_id, razorpay_order_id: orderId, amount_paise: application.fee_paise });
      if (insertError) throw insertError;
    }

    return json({ order_id: orderId, amount: application.fee_paise, currency: "INR", key: deps.keyId });
  };
}

export function verifyPaymentHandler(deps: { admin: SupabaseClient; keySecret: string }) {
  return async (req: Request): Promise<Response> => {
    const { order_id, payment_id, signature } = await req.json().catch(() => ({}));
    if (![order_id, payment_id, signature].every((v) => typeof v === "string" && v)) {
      return json({ error: "order_id, payment_id and signature are required" }, 400);
    }
    if (!(await signatureMatches(`${order_id}|${payment_id}`, deps.keySecret, signature))) {
      return json({ error: "The payment signature is not valid" }, 400);
    }
    const { data: passId, error } = await deps.admin
      .rpc("confirm_payment", { p_order_id: order_id, p_payment_id: payment_id, p_signature: signature });
    if (error) throw error;
    return json({ status: "captured", pass_id: passId });
  };
}

/** Every branch is safe to repeat, because Razorpay redelivers events. */
export function webhookHandler(deps: { admin: SupabaseClient; webhookSecret: string }) {
  return async (req: Request): Promise<Response> => {
    const body = await req.text();
    const signature = req.headers.get("x-razorpay-signature") ?? "";
    if (!(await signatureMatches(body, deps.webhookSecret, signature))) {
      return json({ error: "Invalid signature" }, 400);
    }

    const event = JSON.parse(body);
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id) return json({ status: "ignored" });

    // The Razorpay account may also take payments that have nothing to do with bus passes.
    const { data: known, error: lookupError } = await deps.admin
      .from("payments").select("id").eq("razorpay_order_id", payment.order_id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!known) return json({ status: "ignored" });

    let result;
    if (event.event === "payment.captured" || event.event === "order.paid") {
      result = await deps.admin.rpc("confirm_payment", { p_order_id: payment.order_id, p_payment_id: payment.id });
    } else if (event.event === "payment.failed") {
      result = await deps.admin.rpc("fail_payment", { p_order_id: payment.order_id });
    } else if (event.event === "refund.processed" && payment.amount_refunded >= payment.amount) {
      result = await deps.admin.rpc("refund_payment", { p_order_id: payment.order_id });
    } else {
      return json({ status: "ignored" });
    }
    if (result.error) throw result.error;
    return json({ status: "ok" });
  };
}
