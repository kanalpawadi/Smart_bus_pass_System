import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmDialog, Empty, PageHeader, Pager, QueryView, StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import type { Application, Department, Profile, Route, Stop } from "@/lib/database.types";
import { usePage } from "@/lib/queries";
import { applicationStatus } from "@/lib/status";
import { rpc, supabase } from "@/lib/supabase";
import { formatDateIN, formatMoney, fullName, months } from "@/lib/utils";

type Row = Application & { routes: Route; stops: Stop; student: Profile & { departments: Department | null } };
type Decision = "reviewed" | "approved" | "rejected" | "changes_requested";
const filters: Record<string, string[] | null> = {
  "To review": ["applied", "reviewed"], "Awaiting student": ["changes_requested", "approved"], All: null,
};

export default function FacultyApplications() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState("To review");
  const [page, setPage] = React.useState(0);
  const [asking, setAsking] = React.useState<{ row: Row; status: "rejected" | "changes_requested" } | null>(null);
  const query = usePage<Row>(["applications", filter], page, () => {
    const q = supabase.from("applications")
      .select("*, routes(*), stops(*), student:profiles!student_id(first_name, last_name, student_id, email, phone, departments(name))", { count: "exact" });
    const statuses = filters[filter];
    return (statuses ? q.in("status", statuses) : q).order("created_at", { ascending: filter === "To review" });
  });
  const review = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: Decision; notes?: string }) => rpc("review_application", { p_application_id: id, p_status: status, p_notes: notes ?? null }),
    onSuccess: (_, { status }) => { setAsking(null); toast.success(`Application: ${applicationStatus[status].label.toLowerCase()}`); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["applications"] }),
  });
  if (profile?.role === "faculty_admin" && !profile.department_id) return <><PageHeader title="Applications" /><Empty>You are not assigned to a department yet. Ask an administrator.</Empty></>;
  return (
    <>
      <PageHeader title="Applications" description={profile?.role === "faculty_admin" ? "From students in your department" : "From all departments"}>
        <Select aria-label="Show" className="w-48" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>{Object.keys(filters).map((f) => <option key={f}>{f}</option>)}</Select>
      </PageHeader>
      <QueryView query={query}>{({ rows, total }) => rows.length === 0 ? <Empty>No applications here.</Empty> : (
        <>
          <ul className="space-y-3">
            {rows.map((row) => {
              const open = row.status === "applied" || row.status === "reviewed";
              const decide = (status: Decision) => review.mutate({ id: row.id, status });
              return (
                <li key={row.id} className="space-y-3 rounded-lg border bg-card p-4 text-sm transition hover:border-primary/40 hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-medium">{fullName(row.student)}</p>
                      <p className="text-muted-foreground">{[row.student.student_id, row.student.departments?.name, row.student.phone].filter(Boolean).join(" · ")}</p>
                    </div>
                    <StatusBadge info={applicationStatus[row.status]} />
                  </div>
                  <p>{row.routes.name} · {row.stops.name} · {months(row.duration_months)} · {formatMoney(row.fee_paise)} · <span className="text-muted-foreground">sent {formatDateIN(row.created_at)}</span></p>
                  {row.admin_notes && <p className="rounded-md bg-muted p-3">{row.admin_notes}</p>}
                  {open && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={review.isPending} onClick={() => decide("approved")}>Approve</Button>
                      {row.status === "applied" && <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => decide("reviewed")}>Mark under review</Button>}
                      <Button size="sm" variant="outline" onClick={() => setAsking({ row, status: "changes_requested" })}>Request changes</Button>
                      <Button size="sm" variant="outline" onClick={() => setAsking({ row, status: "rejected" })}>Reject</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pager page={page} total={total} onPage={setPage} />
        </>
      )}</QueryView>
      <ConfirmDialog open={!!asking} onClose={() => setAsking(null)} pending={review.isPending}
        title={asking?.status === "rejected" ? "Reject application" : "Request changes"} description={`${fullName(asking?.row.student)} will see your note.`}
        reasonLabel="Note to the student" action={asking?.status === "rejected" ? "Reject" : "Send request"} variant={asking?.status === "rejected" ? "destructive" : "default"}
        onConfirm={(notes) => asking && review.mutate({ id: asking.row.id, status: asking.status, notes })} />
    </>
  );
}
