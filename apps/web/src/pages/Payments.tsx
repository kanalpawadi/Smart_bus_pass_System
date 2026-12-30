import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DemoCheckout } from "@/components/DemoCheckout";
import { Empty, PageHeader, QueryView, StatusBadge, Table } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { type MyApplication, useMyApplications } from "@/lib/queries";
import { pay, razorpayOn } from "@/lib/razorpay";
import { paymentStatus } from "@/lib/status";
import { invoke, rpc } from "@/lib/supabase";
import { formatDateIN, formatMoney, fullName, months } from "@/lib/utils";

export default function Payments() {
  const applications = useMyApplications();
  return (
    <>
      <PageHeader title="Payments" />
      <QueryView query={applications}>{(rows) => {
        const due = rows.find((a) => a.status === "approved");
        const payments = rows.flatMap((a) => a.payments.map((p) => ({ ...p, route: a.routes.name })))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        return (
          <div className="space-y-8">
            {due && <DueCard application={due} />}
            {payments.length === 0 ? !due && <Empty>No payments yet. You pay once your application is approved.</Empty> : (
              <Table head={["Date", "Route", "Amount", "Status", "Payment ID"]}>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{formatDateIN(p.created_at)}</td><td>{p.route}</td><td>{formatMoney(p.amount_paise)}</td>
                    <td><StatusBadge info={paymentStatus[p.status]} /></td><td className="font-mono text-xs">{p.razorpay_payment_id ?? "–"}</td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        );
      }}</QueryView>
    </>
  );
}

function DueCard({ application }: { application: MyApplication }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [paying, setPaying] = React.useState(false);
  const refresh = () => { for (const key of ["my-applications", "my-passes", "notifications"]) void queryClient.invalidateQueries({ queryKey: [key] }); };
  const finish = () => { refresh(); toast.success("Payment received. Your pass is ready."); navigate("/my-pass"); };
  const checkout = useMutation({
    mutationFn: async () => {
      const order = await invoke<{ order_id: string; amount: number; currency: string; key: string }>("payment-create-order", { application_id: application.id });
      const paid = await pay({
        ...order, name: "College Bus Pass", description: `${application.routes.name}, ${months(application.duration_months)}`,
        prefill: { name: fullName(profile), email: profile?.email ?? undefined, contact: profile?.phone ?? undefined },
      });
      if (!paid) return false;
      try {
        await invoke("payment-verify", { order_id: paid.razorpay_order_id, payment_id: paid.razorpay_payment_id, signature: paid.razorpay_signature });
      } catch {
        // The webhook confirms it too, so the student must not pay a second time.
        throw new Error("Your payment went through but is still being confirmed. Do not pay again: check back in a few minutes.");
      }
      return true;
    },
    onSuccess: (done) => {
      if (done) finish();
      else toast.info("Payment not completed");
    },
    onSettled: refresh,
  });
  return (
    <Card className="max-w-lg">
      <CardHeader><CardTitle>Payment due</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div><p className="text-3xl font-semibold">{formatMoney(application.fee_paise)}</p><p className="mt-1 text-sm text-muted-foreground">{application.routes.name} · {application.stops.name} · {months(application.duration_months)}</p></div>
        <Button className="w-full" disabled={checkout.isPending} onClick={() => (razorpayOn ? checkout.mutate() : setPaying(true))}>{checkout.isPending ? "Processing…" : razorpayOn ? "Pay with Razorpay" : "Pay now"}</Button>
        {paying && (
          <DemoCheckout amount={application.fee_paise} description={`${application.routes.name}, ${months(application.duration_months)}`}
            onPay={() => rpc("pay_demo", { p_application_id: application.id })} onDone={finish}
            onCancel={() => { setPaying(false); toast.info("Payment not completed"); }} />
        )}
      </CardContent>
    </Card>
  );
}
