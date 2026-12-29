import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmDialog, Empty, PageHeader, Pager, QueryView, StatusBadge, Table } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { Pass, Profile, Route } from "@/lib/database.types";
import { usePage } from "@/lib/queries";
import { passStatus } from "@/lib/status";
import { rpc, supabase } from "@/lib/supabase";
import { formatDateIN, fullName } from "@/lib/utils";

type Row = Pass & { routes: Route; student: Profile };

export default function FacultyVerify() {
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState("active");
  const [page, setPage] = React.useState(0);
  const [revoking, setRevoking] = React.useState<Row | null>(null);
  const query = usePage<Row>(["passes", status], page, () => {
    const q = supabase.from("passes").select("*, routes(name), student:profiles!student_id(first_name, last_name, student_id)", { count: "exact" });
    return (status ? q.eq("status", status) : q).order("end_date");
  });
  const revoke = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rpc("revoke_pass", { p_pass_id: id, p_reason: reason }),
    onSuccess: () => { setRevoking(null); toast.success("Pass revoked"); return queryClient.invalidateQueries({ queryKey: ["passes"] }); },
  });
  return (
    <>
      <PageHeader title="Passes">
        <Select aria-label="Status" className="w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="active">Active</option><option value="expired">Expired</option><option value="revoked">Revoked</option><option value="">All</option>
        </Select>
      </PageHeader>
      <QueryView query={query}>{({ rows, total }) => rows.length === 0 ? <Empty>No passes here.</Empty> : (
        <>
          <Table head={["Student", "Route", "Valid", "Status", ""]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{fullName(p.student)}<span className="block text-xs text-muted-foreground">{p.student.student_id}</span></td><td>{p.routes.name}</td>
                <td className="whitespace-nowrap">{formatDateIN(p.start_date)} to {formatDateIN(p.end_date)}</td><td><StatusBadge info={passStatus[p.status]} /></td>
                <td className="text-right">{p.status === "active" && <Button size="sm" variant="outline" onClick={() => setRevoking(p)}>Revoke</Button>}</td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={total} onPage={setPage} />
        </>
      )}</QueryView>
      <ConfirmDialog open={!!revoking} onClose={() => setRevoking(null)} pending={revoke.isPending} title="Revoke this pass?"
        description={`${fullName(revoking?.student)} will not be able to travel with it. This cannot be undone, and it does not refund the payment.`}
        reasonLabel="Reason, shown to the student" action="Revoke pass" onConfirm={(reason) => revoking && revoke.mutate({ id: revoking.id, reason })} />
    </>
  );
}
