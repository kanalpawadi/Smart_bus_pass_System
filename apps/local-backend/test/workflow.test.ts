import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { buyPass, createWorld, route, submit, type World } from "./helpers.ts";

let w: World;
beforeAll(async () => { w = await createWorld(); }, 60_000);
afterAll(() => w.backend.close());
beforeEach(async () => {
  await w.db.exec("delete from public.passes; delete from public.applications; delete from public.notifications; update public.routes set total_seats = 40");
});

const review = (who: World["student"], id: string, status: string, notes?: string) =>
  who.rpc("review_application", { p_application_id: id, p_status: status, p_notes: notes ?? null });

test("the fee comes from the fee table", async () => {
  const { data } = await submit(w, w.student, "NCL", 3);
  expect(data).toMatchObject({ fee_paise: 40000, status: "applied" });
  expect((await submit(w, w.student, "NCL", 5)).error?.message).toMatch(/No fee is set/);
});

test("a stop must belong to the route", async () => {
  const [ncl, scr] = await Promise.all([route(w, "NCL"), route(w, "SCR")]);
  const { error } = await w.student.rpc("submit_application", { p_route_id: ncl.id, p_stop_id: scr.stops[0].id, p_duration_months: 1 });
  expect(error?.message).toMatch(/not on the selected route/);
});

test("only one application can be open", async () => {
  await submit(w, w.student);
  expect((await submit(w, w.student)).error?.message).toMatch(/already have an application/);
});

test("faculty review their own department only", async () => {
  const { data: own } = await submit(w, w.student);
  const { data: other } = await submit(w, w.student2);
  expect((await review(w.faculty, other.id, "approved")).error?.code).toBe("42501");
  expect((await review(w.faculty, own.id, "approved")).data.status).toBe("approved");
  expect((await w.student.from("notifications").select("title")).data).toEqual([{ title: "Application approved" }]);
});

test("rejecting needs a note, and changes requested can be resubmitted", async () => {
  const { data: app } = await submit(w, w.student);
  expect((await review(w.faculty, app.id, "rejected")).error?.message).toMatch(/Add a note/);
  await review(w.faculty, app.id, "changes_requested", "Pick the nearer stop");
  const { data: again } = await submit(w, w.student, "SCR");
  expect(again).toMatchObject({ id: app.id, status: "applied", admin_notes: null });
});

test("the last seat goes to one student, and withdrawing frees it", async () => {
  await w.db.exec("update public.routes set total_seats = 1");
  const { data: a } = await submit(w, w.student);
  const { data: b } = await submit(w, w.student2);
  expect((await review(w.admin, a.id, "approved")).error).toBeNull();
  expect((await review(w.admin, b.id, "approved")).error?.message).toMatch(/No seats/);
  expect((await w.student.rpc("cancel_application", { p_application_id: a.id })).error).toBeNull();
  expect((await review(w.admin, b.id, "approved")).error).toBeNull();
});

test("a pass verifies for conductors by full code and by short code", async () => {
  const { pass } = await buyPass(w, w.student);
  for (const code of [pass.token, pass.token.slice(0, 8), `${pass.token.slice(0, 4)}-${pass.token.slice(4, 8)}`.toUpperCase()]) {
    const { data } = await w.conductor.rpc("verify_pass", { p_code: code });
    expect(data).toMatchObject({ status: "valid", student: { name: "Asha Rao", student_id: "CSE-2024-017" } });
  }
  expect((await w.conductor.rpc("verify_pass", { p_code: "%%%%%%%%" })).data.status).toBe("not_found");
  expect((await w.conductor.rpc("verify_pass", { p_code: "0".repeat(32) })).data.status).toBe("not_found");
});

test("a revoked pass stops working", async () => {
  const { pass } = await buyPass(w, w.student);
  expect((await w.conductor.rpc("revoke_pass", { p_pass_id: pass.id, p_reason: "x" })).error?.code).toBe("42501");
  expect((await w.faculty.rpc("revoke_pass", { p_pass_id: pass.id, p_reason: "Left the college" })).error).toBeNull();
  expect((await w.conductor.rpc("verify_pass", { p_code: pass.token })).data.status).toBe("revoked");
  expect((await submit(w, w.student)).error).toBeNull();
});

test("renewal opens 15 days before the end and starts the day after", async () => {
  const { pass } = await buyPass(w, w.student);
  expect((await submit(w, w.student)).error?.message).toMatch(/renew it in the last 15 days/);
  await w.db.query("update public.passes set start_date = public.ist_today() - 20, end_date = public.ist_today() + 10 where id = $1", [pass.id]);
  const { pass: next } = await buyPass(w, w.student, 3);
  const { rows: [r] } = await w.db.query<{ gap: number }>(
    "select n.start_date - p.end_date as gap from public.passes n join public.passes p on p.id = n.renewed_from where n.id = $1", [next.id]);
  expect(r.gap).toBe(1);
  expect((await w.conductor.rpc("verify_pass", { p_code: pass.token })).data.status).toBe("valid");
  expect((await w.conductor.rpc("verify_pass", { p_code: next.token })).data.status).toBe("not_yet_active");
});

test("a renewal on a full route reuses the student's own seat", async () => {
  await w.db.exec("update public.routes set total_seats = 1");
  const { pass } = await buyPass(w, w.student);
  await w.db.query("update public.passes set start_date = public.ist_today() - 20, end_date = public.ist_today() + 10 where id = $1", [pass.id]);
  expect((await submit(w, w.student2)).error?.message).toMatch(/No seats/);
  expect((await submit(w, w.student)).error).toBeNull();
});

test("maintenance reminds once and expires old passes", async () => {
  const { pass } = await buyPass(w, w.student);
  await w.db.query("update public.passes set end_date = public.ist_today() + 7 where id = $1", [pass.id]);
  expect((await w.service.rpc("run_pass_maintenance")).data).toEqual({ expired: 0, reminded: 1 });
  expect((await w.service.rpc("run_pass_maintenance")).data).toEqual({ expired: 0, reminded: 0 });
  await w.db.query("update public.passes set start_date = public.ist_today() - 9, end_date = public.ist_today() - 1 where id = $1", [pass.id]);
  expect((await w.service.rpc("run_pass_maintenance")).data).toEqual({ expired: 1, reminded: 0 });
  expect((await w.student.from("applications").select("status").single()).data!.status).toBe("expired");
});

test("admin totals match what happened", async () => {
  await buyPass(w, w.student, 3);
  await submit(w, w.student2);
  const { data: stats } = await w.admin.rpc("admin_stats");
  expect(stats).toMatchObject({ awaiting_review: 1, awaiting_payment: 0, active_passes: 1, collected_paise: 40000 });
  expect(stats.routes.find((r: { code: string }) => r.code === "NCL").seats_left).toBe(39);
  const { data: months } = await w.admin.rpc("admin_revenue_by_month", { p_months: 6 });
  expect(months).toHaveLength(6);
  expect(months[5]).toMatchObject({ amount_paise: 40000, payments: 1 });
});
