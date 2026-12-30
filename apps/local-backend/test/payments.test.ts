import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { webhookHandler } from "../../../supabase/functions/_shared/payments.ts";
import { hmacHex } from "../../../supabase/functions/_shared/razorpay.ts";
import { buyPass, createWorld, submit, type World } from "./helpers.ts";

let w: World;
beforeAll(async () => { w = await createWorld(); }, 60_000);
afterAll(() => w.backend.close());
beforeEach(async () => { await w.db.exec("delete from public.passes; delete from public.applications"); });

const order = (who: World["student"], id: string) => who.functions.invoke("payment-create-order", { body: { application_id: id } });

async function approved() {
  const { data: app } = await submit(w, w.student);
  await w.admin.rpc("review_application", { p_application_id: app.id, p_status: "approved" });
  return app;
}

async function webhook(event: string, payment: object, signature?: string) {
  const handler = webhookHandler({ admin: w.service, webhookSecret: "s" });
  const body = JSON.stringify({ event, payload: { payment: { entity: payment } } });
  return handler(new Request("http://x/", { method: "POST", body, headers: { "x-razorpay-signature": signature ?? await hmacHex(body, "s") } }));
}

test("an order needs an approved application of one's own", async () => {
  const { data: pending } = await submit(w, w.student);
  expect((await order(w.student, pending.id)).error).not.toBeNull();
  await w.admin.rpc("review_application", { p_application_id: pending.id, p_status: "approved" });
  expect((await order(w.student2, pending.id)).error).not.toBeNull();
  expect((await order(w.anon, pending.id)).error).not.toBeNull();
  expect((await order(w.student, pending.id)).data).toMatchObject({ amount: pending.fee_paise, currency: "INR" });
});

test("trying again after cancelling reuses the same order", async () => {
  const app = await approved();
  const first = await order(w.student, app.id);
  const second = await order(w.student, app.id);
  expect(second.data.order_id).toBe(first.data.order_id);
});

test("a forged signature does not issue a pass", async () => {
  const app = await approved();
  const { data } = await order(w.student, app.id);
  const { error } = await w.student.functions.invoke("payment-verify", { body: { order_id: data.order_id, payment_id: "pay_x", signature: "0".repeat(64) } });
  expect(error).not.toBeNull();
  expect((await w.student.from("passes").select("id")).data).toEqual([]);
});

test("the callback and the webhook together issue one pass", async () => {
  const { order: o, body, pass } = await buyPass(w, w.student);
  expect((await webhook("payment.captured", { id: body.payment_id, order_id: o.order_id })).status).toBe(200);
  const { data: again } = await w.student.functions.invoke("payment-verify", { body });
  expect(again.pass_id).toBe(pass.id);
  expect((await w.student.from("passes").select("id")).data).toHaveLength(1);
});

test("the webhook alone issues the pass when the browser never reports back", async () => {
  const app = await approved();
  const { data } = await order(w.student, app.id);
  await webhook("payment.failed", { id: "pay_1", order_id: data.order_id });
  expect((await w.student.from("payments").select("status").single()).data!.status).toBe("failed");
  await webhook("payment.captured", { id: "pay_2", order_id: data.order_id });
  expect((await w.student.from("applications").select("status").single()).data!.status).toBe("pass_ready");
});

test("webhooks with a bad signature or an unknown order change nothing", async () => {
  expect((await webhook("payment.captured", { id: "p", order_id: "o" }, "bad")).status).toBe(400);
  expect(await (await webhook("payment.captured", { id: "p", order_id: "someone-elses" })).json()).toEqual({ status: "ignored" });
});

test("a full refund revokes the pass, a partial one does not", async () => {
  const { order: o, body, pass } = await buyPass(w, w.student);
  const entity = { id: body.payment_id, order_id: o.order_id, amount: o.amount };
  await webhook("refund.processed", { ...entity, amount_refunded: 100 });
  expect((await w.conductor.rpc("verify_pass", { p_code: pass.token })).data.status).toBe("valid");
  await webhook("refund.processed", { ...entity, amount_refunded: o.amount });
  expect((await w.conductor.rpc("verify_pass", { p_code: pass.token })).data.status).toBe("revoked");
});

test("a demo payment issues one pass, only for one's own approved application", async () => {
  const pay = (who: World["student"], id: string) => who.rpc("pay_demo", { p_application_id: id });
  const { data: app } = await submit(w, w.student);
  expect((await pay(w.student, app.id)).error).not.toBeNull(); // not approved yet
  await w.admin.rpc("review_application", { p_application_id: app.id, p_status: "approved" });
  for (const who of [w.student2, w.admin, w.anon]) expect((await pay(who, app.id)).error).not.toBeNull();
  const { data: passId, error } = await pay(w.student, app.id);
  expect(error).toBeNull();
  expect((await pay(w.student, app.id)).error).not.toBeNull(); // already paid
  expect((await w.student.from("passes").select("id")).data).toEqual([{ id: passId }]);
  const { data: payment } = await w.student.from("payments").select("status, amount_paise, razorpay_payment_id").single();
  expect(payment).toMatchObject({ status: "captured", amount_paise: app.fee_paise });
  expect(payment!.razorpay_payment_id).toMatch(/^pay_demo_/);
});
