import type { PaymentStatus } from "@/lib/database.types";
import { paymentStatus } from "@/lib/status";
import { rpc, supabase, unwrap } from "@/lib/supabase";
import { formatDateTimeIN, fullName } from "@/lib/utils";
import { PAYMENT_COLUMNS, type PaymentRow } from "@/pages/AdminPayments";

export interface Month { month: string; amount_paise: number; payments: number }
export interface Stats {
  students: number; awaiting_review: number; awaiting_payment: number; active_passes: number; collected_paise: number;
  routes: { id: string; name: string; code: string; total_seats: number; seats_left: number }[];
}
export interface ReportPayment { date: string; student: string; rollNumber: string; route: string; amount_paise: number; status: PaymentStatus; statusLabel: string }
export interface ReportData { stats: Stats; months: Month[]; payments: ReportPayment[] }

export const monthName = (date: string) => new Date(date).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
export const fetchMonths = (span: number) => rpc<Month[]>("admin_revenue_by_month", { p_months: span });

const BATCH = 1000; // the most rows Supabase returns at once

/** Every payment, or those since the start of a month (YYYY-MM-DD, in India), oldest first. */
export async function fetchPayments(since?: string): Promise<PaymentRow[]> {
  const rows: PaymentRow[] = [];
  for (let from = 0; ; from += BATCH) {
    const query = supabase.from("payments").select(PAYMENT_COLUMNS);
    const batch = unwrap<PaymentRow[]>(await (since ? query.gte("created_at", new Date(`${since.slice(0, 10)}T00:00:00+05:30`).toISOString()) : query)
      .order("created_at").order("id").range(from, from + BATCH - 1));
    rows.push(...batch);
    if (batch.length < BATCH) return rows;
  }
}

export async function fetchReport(span: number): Promise<ReportData> {
  const [stats, months] = await Promise.all([rpc<Stats>("admin_stats"), fetchMonths(span)]);
  const payments = await fetchPayments(months[0].month);
  return {
    stats, months,
    payments: payments.map((p) => ({
      date: formatDateTimeIN(p.created_at), student: fullName(p.applications.student), rollNumber: p.applications.student.student_id ?? "",
      route: p.applications.routes.name, amount_paise: p.amount_paise, status: p.status, statusLabel: paymentStatus[p.status].label,
    })),
  };
}
