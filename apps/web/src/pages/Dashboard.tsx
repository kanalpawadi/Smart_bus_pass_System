import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Info } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DaysRing } from "@/components/motion";
import { ProgressTracker } from "@/components/ProgressTracker";
import { ConfirmDialog, PageHeader, QueryView, StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { canApply, currentPass, isOpen } from "@/lib/passes";
import { type MyApplication, useMyApplications, useMyPasses } from "@/lib/queries";
import { applicationStatus } from "@/lib/status";
import { rpc } from "@/lib/supabase";
import { daysUntil, formatDateIN, formatMoney, months, todayIN } from "@/lib/utils";

export default function Dashboard() {
  const { profile } = useAuth();
  const applications = useMyApplications();
  const passes = useMyPasses();
  const missing = [!profile?.department_id && "department", !profile?.photo_url && "photo"].filter(Boolean).join(" and ");
  return (
    <>
      <PageHeader title={`Hello, ${profile?.first_name ?? "there"}`} />
      {missing && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm">
          <Info className="h-4 w-4 text-primary" /><span className="flex-1">Add your {missing} to your profile.</span>
          <Button size="sm" variant="outline" asChild><Link to="/profile">Open profile</Link></Button>
        </div>
      )}
      <QueryView query={passes}>{(passRows) => (
        <QueryView query={applications}>{([application]) => {
          const pass = currentPass(passRows);
          const mayApply = canApply(application, passRows);
          // Once its pass exists, the application itself is no longer news.
          const showApplication = application && (isOpen(application) || (!pass && application.status !== "cancelled"));
          return (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="animate-slide-up transition-shadow hover:shadow-lg">
                <CardHeader><CardTitle>Your pass</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {pass ? (
                    <div className="flex items-center gap-5">
                      {pass.start_date <= todayIN() && <DaysRing left={daysUntil(pass.end_date)} total={daysUntil(pass.end_date, pass.start_date)} />}
                      <div className="space-y-3">
                      <p className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        {pass.start_date > todayIN() ? `Starts ${formatDateIN(pass.start_date)}` : `Valid until ${formatDateIN(pass.end_date)}`}
                      </p>
                      <p className="text-sm text-muted-foreground">{pass.routes.name} · {pass.stops.name}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild><Link to="/my-pass">Show pass</Link></Button>
                        {mayApply && <Button variant="outline" asChild><Link to="/apply">Renew</Link></Button>}
                      </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">You do not have an active pass.</p>
                      {mayApply && !isOpen(application) && <Button asChild><Link to="/apply">Apply for a pass</Link></Button>}
                    </>
                  )}
                </CardContent>
              </Card>
              {showApplication && <ApplicationCard application={application} />}
            </div>
          );
        }}</QueryView>
      )}</QueryView>
    </>
  );
}

function ApplicationCard({ application }: { application: MyApplication }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = React.useState(false);
  const withdraw = useMutation({
    mutationFn: () => rpc("cancel_application", { p_application_id: application.id }),
    onSuccess: () => { setConfirming(false); toast.success("Application withdrawn"); return queryClient.invalidateQueries({ queryKey: ["my-applications"] }); },
  });
  const { status } = application;
  return (
    <Card className="animate-slide-up transition-shadow [animation-delay:120ms] hover:shadow-lg">
      <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle>Your application</CardTitle><StatusBadge info={applicationStatus[status]} /></CardHeader>
      <CardContent className="space-y-5">
        <ProgressTracker status={status} />
        <p className="text-sm">{application.routes.name} · {application.stops.name} · {months(application.duration_months)} · {formatMoney(application.fee_paise)}</p>
        {(status === "applied" || status === "reviewed") && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Clock className="h-4 w-4" /> Your department is reviewing it.</p>}
        {application.admin_notes && <p className="rounded-md bg-muted p-3 text-sm">{application.admin_notes}</p>}
        <div className="flex flex-wrap gap-2">
          {status === "approved" && <Button asChild><Link to="/payments">Pay {formatMoney(application.fee_paise)}</Link></Button>}
          {status === "changes_requested" && <Button asChild><Link to="/apply">Update application</Link></Button>}
          {isOpen(application) && status !== "paid" && <Button variant="outline" onClick={() => setConfirming(true)}>Withdraw</Button>}
        </div>
        <ConfirmDialog open={confirming} onClose={() => setConfirming(false)} title="Withdraw this application?" description="Your seat is released. You can apply again later." action="Withdraw application" pending={withdraw.isPending} onConfirm={() => withdraw.mutate()} />
      </CardContent>
    </Card>
  );
}
