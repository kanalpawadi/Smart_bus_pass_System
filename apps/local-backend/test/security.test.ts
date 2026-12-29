import { afterAll, beforeAll, expect, test } from "vitest";
import { createWorld, submit, type World } from "./helpers.ts";

let w: World;
beforeAll(async () => { w = await createWorld(); }, 60_000);
afterAll(() => w.backend.close());

const myId = async (c: World["student"]) => (await c.auth.getUser()).data.user!.id;

test("signing up creates a student profile, whatever role the metadata asks for", async () => {
  const { data: dept } = await w.anon.from("departments").select("id").eq("code", "ME").single();
  const { data } = await w.anon.auth.signUp({
    email: "new@demo.test", password: "long-enough",
    options: { data: { first_name: "New", role: "super_admin", department_id: dept!.id } },
  });
  const { data: profile } = await w.service.from("profiles").select("*").eq("id", data.user!.id).single();
  expect(profile).toMatchObject({ role: "student", first_name: "New", department_id: dept!.id });
  await w.anon.auth.signOut();
});

test("visitors can list departments and nothing else", async () => {
  expect((await w.anon.from("departments").select("*")).data).toHaveLength(4);
  for (const table of ["profiles", "routes", "applications", "payments", "passes", "audit_logs"]) {
    expect((await w.anon.from(table).select("*")).error?.code, table).toBe("42501");
  }
});

test("each role sees only the profiles it needs", async () => {
  const names = async (c: World["student"]) => ((await c.from("profiles").select("email")).data ?? []).map((p) => p.email).sort();
  expect(await names(w.student)).toEqual(["student@demo.test"]);
  expect(await names(w.conductor)).toEqual(["conductor@demo.test"]);
  expect(await names(w.faculty)).toEqual(["faculty@demo.test", "student@demo.test"]);
  expect((await names(w.admin)).length).toBeGreaterThanOrEqual(5);
});

test("students cannot promote themselves or move department", async () => {
  const id = await myId(w.student);
  expect((await w.student.from("profiles").update({ role: "super_admin" }).eq("id", id)).error?.code).toBe("42501");
  const { data: ece } = await w.student.from("departments").select("id").eq("code", "ECE").single();
  expect((await w.student.from("profiles").update({ department_id: ece!.id }).eq("id", id)).error?.code).toBe("42501");
  expect((await w.student.from("profiles").update({ phone: "9876543210" }).eq("id", id)).error).toBeNull();
});

test("students cannot write the workflow tables or call the payment functions", async () => {
  const id = await myId(w.student);
  const { data: app } = await submit(w, w.student);
  const attempts = await Promise.all([
    w.student.from("applications").update({ status: "approved" }).eq("id", app.id),
    w.student.from("payments").insert({ application_id: app.id, amount_paise: 1, status: "captured" }),
    w.student.from("passes").insert({ student_id: id, application_id: app.id, route_id: app.route_id, stop_id: app.stop_id, token: "x", start_date: "2026-01-01", end_date: "2030-01-01" }),
    w.student.from("notifications").insert({ user_id: id, type: "x", title: "x", message: "x" }),
    w.student.from("audit_logs").insert({ action: "x", table_name: "x" }),
    w.student.from("fees").update({ amount_paise: 1 }).eq("route_id", app.route_id).select().single(),
    w.student.rpc("confirm_payment", { p_order_id: "x", p_payment_id: "x" }),
    w.student.rpc("notify", { p_user: id, p_type: "x", p_title: "x", p_message: "x" }),
    w.student.rpc("run_pass_maintenance"),
    w.student.rpc("review_application", { p_application_id: app.id, p_status: "approved" }),
    w.student.rpc("verify_pass", { p_code: "deadbeef" }),
    w.student.rpc("admin_stats"),
  ]);
  attempts.forEach((a, i) => expect(a.error, `attempt ${i}`).not.toBeNull());
  const { data: after } = await w.student.from("applications").select("status").eq("id", app.id).single();
  expect(after!.status).toBe("applied");
});

test("students cannot see each other's applications", async () => {
  expect((await w.student2.from("applications").select("*")).data).toEqual([]);
});

test("administrators cannot change their own role, but can change others", async () => {
  expect((await w.admin.from("profiles").update({ role: "student" }).eq("id", await myId(w.admin))).error?.code).toBe("42501");
  expect((await w.admin.from("profiles").update({ role: "conductor" }).eq("id", await myId(w.student2))).error).toBeNull();
  const { data: log } = await w.admin.from("audit_logs").select("*").eq("table_name", "profiles").order("created_at", { ascending: false }).limit(1);
  expect(log![0].new_data.role).toBe("conductor");
});
