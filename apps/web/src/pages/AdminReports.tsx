import { useMutation, useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText } from "lucide-react";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ReportBuilder } from "@/components/ReportBuilder";
import { PageHeader, QueryView, Table } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { downloadFile, toCsv } from "@/lib/files";
import { fetchMonths, fetchPayments, monthName } from "@/lib/report-data";
import { paymentStatus } from "@/lib/status";
import { formatDateTimeIN, formatMoney, fullName, todayIN } from "@/lib/utils";

export default function AdminReports() {
  const [span, setSpan] = React.useState(12);
  const [building, setBuilding] = React.useState(false);
  const query = useQuery({ queryKey: ["admin-revenue", span], queryFn: () => fetchMonths(span) });
  const exportCsv = useMutation({
    mutationFn: async () => {
      const rows = await fetchPayments();
      const csv = toCsv([["Date", "Student", "Roll number", "Route", "Amount (INR)", "Status", "Order ID", "Payment ID"], ...rows.map((p) => [
        formatDateTimeIN(p.created_at), fullName(p.applications.student), p.applications.student.student_id, p.applications.routes.name,
        p.amount_paise / 100, paymentStatus[p.status].label, p.razorpay_order_id, p.razorpay_payment_id])]);
      downloadFile(`bus-pass-payments-${todayIN()}.csv`, `\uFEFF${csv}`, "text/csv"); // the mark makes Excel read UTF-8
      return rows.length;
    },
    onSuccess: (n) => toast.success(`Exported ${n} payment${n === 1 ? "" : "s"}`),
  });
  return (
    <>
      <PageHeader title="Reports">
        <div className="flex flex-wrap gap-2">
          <Select aria-label="Period" className="w-40" value={span} onChange={(e) => setSpan(Number(e.target.value))}>{[6, 12, 24].map((n) => <option key={n} value={n}>Last {n} months</option>)}</Select>
          <Button variant="outline" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate()}><FileSpreadsheet className="h-4 w-4" /> Export payments</Button>
          <Button onClick={() => setBuilding(true)}><FileText className="h-4 w-4" /> Create PDF</Button>
        </div>
      </PageHeader>
      {building && <ReportBuilder initialSpan={span} onClose={() => setBuilding(false)} />}
      <QueryView query={query}>{(rows) => (
        <div className="space-y-6">
          <Card><CardContent className="pt-6">
            <h2 className="text-sm text-muted-foreground">Fees collected per month</h2>
            <p className="mb-4 text-3xl font-semibold">{formatMoney(rows.reduce((sum, m) => sum + m.amount_paise, 0))}</p>
            <div className="h-64" role="img" aria-label="Bar chart of fees collected per month. The table below has the same numbers.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.map((m) => ({ ...m, label: monthName(m.month), rupees: m.amount_paise / 100 }))} margin={{ left: 0, right: 0, top: 8 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis width={64} tickLine={false} axisLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} tickFormatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={({ active, payload }) => active && payload?.[0] ? (
                    <div className="rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow"><p className="font-medium">{formatMoney(payload[0].payload.amount_paise)}</p><p className="text-muted-foreground">{payload[0].payload.label} · {payload[0].payload.payments} payments</p></div>) : null} />
                  <Bar dataKey="rupees" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent></Card>
          <Table keep head={["Month", "Payments", "Collected"]}>{[...rows].reverse().map((m) => <tr key={m.month}><td>{monthName(m.month)}</td><td className="tabular-nums">{m.payments}</td><td className="tabular-nums">{formatMoney(m.amount_paise)}</td></tr>)}</Table>
        </div>
      )}</QueryView>
    </>
  );
}
