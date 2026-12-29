import { writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { expect, test } from "vitest";
import { toCsv } from "@/lib/files";
import { buildPassPdf } from "@/lib/pass-pdf";
import { latin, shorten } from "@/lib/pdf-text";
import { clampFit, minZoom, wholeZoom, zoomTo } from "@/lib/photo-fit";
import { canApply, currentPass } from "@/lib/passes";
import { buildReportPdf, rupees } from "@/lib/report-pdf";
import { daysUntil, formatDateIN, formatMoney, shortCode, todayIN } from "@/lib/utils";
import { feeSchema, registerSchema } from "@/lib/validations";

const pass = (start_date: string, end_date: string, status: "active" | "revoked" = "active") => ({ start_date, end_date, status });

test("dates follow India, not the device", () => {
  expect(todayIN(new Date("2026-03-31T20:00:00Z"))).toBe("2026-04-01");
  expect(formatDateIN("2026-04-01")).toMatch(/^1 Apr 2026$/);
  expect(daysUntil("2026-04-10", "2026-04-01")).toBe(9);
});

test("money and codes", () => {
  expect(formatMoney(1234567)).toBe("₹12,345.67");
  expect(shortCode("abcd1234ef")).toBe("ABCD-1234");
});

test("the pass in use wins over an upcoming renewal, and still counts on its last day", () => {
  const now = pass("2026-03-02", "2026-04-01"), next = pass("2026-04-02", "2026-05-01");
  expect(currentPass([next, now], "2026-04-01")).toBe(now);
  expect(currentPass([next, now], "2026-04-02")).toBe(next);
  expect(currentPass([pass("2026-03-02", "2026-04-01", "revoked")], "2026-03-10")).toBeUndefined();
});

test("renewal opens in the last 15 days", () => {
  const p = [pass("2026-03-01", "2026-03-31")];
  expect(canApply({ status: "pass_ready" }, p, "2026-03-15")).toBe(false);
  expect(canApply({ status: "pass_ready" }, p, "2026-03-16")).toBe(true);
  expect(canApply({ status: "applied" }, [], "2026-03-16")).toBe(false);
  expect(canApply({ status: "changes_requested" }, [], "2026-03-16")).toBe(true);
});

test("CSV cells are quoted and cannot run as formulas", () => {
  expect(toCsv([["a,b", 'say "hi"', "=1+1", -5, null]])).toBe(`"a,b","say ""hi""","'=1+1","-5",""`);
});

test("form rules", () => {
  expect(feeSchema.parse({ route_id: "r", duration_months: "3", amount: "150.50" })).toEqual({ route_id: "r", duration_months: 3, amount: 150.5 });
  expect(feeSchema.safeParse({ route_id: "r", duration_months: "", amount: "" }).success).toBe(false);
  const person = { first_name: "A", last_name: "B", email: "a@b.in", phone: "", department_id: "d", student_id: "1", password: "12345678" };
  expect(registerSchema.safeParse(person).success).toBe(true);
  expect(registerSchema.safeParse({ ...person, phone: "12345" }).success).toBe(false);
});

test("the PDF is built even for names outside the built-in fonts", async () => {
  expect(latin("आशा – Rao")).toMatch(/^\?+ - Rao$/);
  const pdf = await buildPassPdf({ name: "आशा Rao", studentId: "1", department: null, photo: null, route: "North", stop: "Gate", startDate: "2026-04-01", endDate: "2026-04-30", token: "a".repeat(32) });
  expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
});

test("long names are cut between whole letters, never inside one", () => {
  const width = (t: string) => t.length;
  expect(shorten("Asha", 10, width)).toBe("Asha");
  expect(shorten("North Campus Loop", 10, width)).toBe("North C...");
  expect(shorten("किरणकुमार", 5, width)).toBe("कि..."); // the vowel sign stays with its letter
});

test("a photo stays in its frame", () => {
  const tall = { width: 200, height: 400 };
  expect(wholeZoom(tall)).toBe(0.5);
  expect(clampFit({ zoom: 1, x: 3, y: 3 }, tall)).toEqual({ zoom: 1, x: 0, y: 0.5 });
  expect(clampFit({ zoom: 0, x: 0, y: 0 }, tall).zoom).toBe(minZoom(tall));
  expect(zoomTo({ zoom: 1, x: 0, y: 0.2 }, 2, tall)).toEqual({ zoom: 2, x: 0, y: 0.4 });
});

test("a long report runs over several pages, and its contents are clickable", async () => {
  expect(rupees(12345600)).toBe("Rs 1,23,456.00");
  const months = Array.from({ length: 24 }, (_, i) => ({ month: new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10), amount_paise: (i % 5) * 4000000, payments: i % 5 }));
  const payments = Array.from({ length: 120 }, (_, i) => ({ date: "28 Dec 2026, 4:50 pm", student: `Student With A Long Name ${i}`, rollNumber: `CSE-2024-${i}`, route: "North Campus Loop", amount_paise: 40000, status: "captured" as const, statusLabel: i % 2 ? "Paid" : "Not completed" }));
  const stats = { students: 120, awaiting_review: 3, awaiting_payment: 4, active_passes: 90, collected_paise: 1, routes: [{ id: "1", name: "North Campus Loop", code: "NCL", total_seats: 40, seats_left: 12 }] };
  const bytes = await buildReportPdf({ stats, months, payments }, ["payments", "summary", "fees", "routes"], "28 Dec 2026");
  if (process.env.REPORT_SAMPLE) writeFileSync(process.env.REPORT_SAMPLE, bytes);
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBeGreaterThan(3);
  expect(doc.getPage(0).node.Annots()?.size()).toBe(4);
  const short = await PDFDocument.load(await buildReportPdf({ stats, months: months.slice(0, 1), payments: [] }, ["payments"], "28 Dec 2026"));
  expect(short.getPageCount()).toBe(1);
});
