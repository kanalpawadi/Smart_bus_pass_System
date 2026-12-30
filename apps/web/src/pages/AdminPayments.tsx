import * as React from "react";
import { Empty, PageHeader, Pager, QueryView, StatusBadge, Table } from "@/components/shared";
import { Select } from "@/components/ui/select";
import type { Application, Payment, Profile, Route } from "@/lib/database.types";
import { usePage } from "@/lib/queries";
import { razorpayOn } from "@/lib/razorpay";
import { paymentStatus } from "@/lib/status";
import { supabase } from "@/lib/supabase";
import { formatDateTimeIN, formatMoney, fullName } from "@/lib/utils";

export type PaymentRow = Payment & { applications: Application & { routes: Route; student: Profile } };
export const PAYMENT_COLUMNS = "*, applications(routes(name), student:profiles!student_id(first_name, last_name, student_id))";

export default function AdminPayments() {
  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(0);
  const query = usePage<PaymentRow>(["admin-payments", status], page, () => {
    const q = supabase.from("payments").select(PAYMENT_COLUMNS, { count: "exact" });
    return (status ? q.eq("status", status) : q).order("created_at", { ascending: false });
  });
  return (
    <>
      <PageHeader title="Payments" description={razorpayOn ? "Make refunds in the Razorpay dashboard. A full refund cancels the pass here." : "Demo payments: no real money has been taken."}>
        <Select aria-label="Status" className="w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}><option value="">All payments</option>{Object.entries(paymentStatus).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}</Select>
      </PageHeader>
      <QueryView query={query}>{({ rows, total }) => rows.length === 0 ? <Empty>No payments here.</Empty> : (
        <>
          <Table head={["Date", "Student", "Route", "Amount", "Status", "Payment ID"]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{formatDateTimeIN(p.created_at)}</td><td>{fullName(p.applications.student)}<span className="block text-xs text-muted-foreground">{p.applications.student.student_id}</span></td><td>{p.applications.routes.name}</td>
                <td className="tabular-nums">{formatMoney(p.amount_paise)}</td><td><StatusBadge info={paymentStatus[p.status]} /></td><td className="font-mono text-xs">{p.razorpay_payment_id ?? p.razorpay_order_id}</td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={total} onPage={setPage} />
        </>
      )}</QueryView>
    </>
  );
}
