import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { toast } from "sonner";
import { roleLabels } from "@/components/layout/nav";
import { ConfirmDialog, Empty, PageHeader, Pager, QueryView, Table } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import type { Profile, Role } from "@/lib/database.types";
import { searchTerm, useDepartments, usePage } from "@/lib/queries";
import { supabase, unwrap } from "@/lib/supabase";
import { fullName } from "@/lib/utils";

export default function AdminUsers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const departments = useDepartments();
  const [search, setSearch] = React.useState("");
  const term = searchTerm(React.useDeferredValue(search));
  const [role, setRole] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [changing, setChanging] = React.useState<{ person: Profile; role: Role } | null>(null);
  const query = usePage<Profile>(["users", term, role], page, () => {
    let q = supabase.from("profiles").select("id, first_name, last_name, email, role, student_id, department_id", { count: "exact" });
    if (term) q = q.or(["first_name", "last_name", "email", "student_id"].map((c) => `${c}.ilike.*${term}*`).join(","));
    if (role) q = q.eq("role", role);
    return q.order("first_name");
  });
  const update = useMutation({
    mutationFn: async ({ id, ...changes }: Partial<Profile> & { id: string }) => unwrap(await supabase.from("profiles").update(changes).eq("id", id)),
    onSuccess: () => { setChanging(null); toast.success("Saved"); return queryClient.invalidateQueries({ queryKey: ["users"] }); },
  });
  return (
    <>
      <PageHeader title="Users" description="People register as students. Change the role here to make someone staff." />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input aria-label="Search users" placeholder="Name, email or roll number" className="max-w-sm" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
        <Select aria-label="Role" className="w-44" value={role} onChange={(e) => { setRole(e.target.value); setPage(0); }}><option value="">All roles</option>{Object.entries(roleLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      </div>
      <QueryView query={query}>{({ rows, total }) => rows.length === 0 ? <Empty>No one matches.</Empty> : (
        <>
          <Table head={["Name", "Role", "Department"]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{fullName(p)}<span className="block text-xs text-muted-foreground">{[p.email, p.student_id].filter(Boolean).join(" · ")}</span></td>
                <td><Select aria-label={`Role of ${fullName(p)}`} className="w-40" value={p.role} disabled={p.id === user?.id} onChange={(e) => setChanging({ person: p, role: e.target.value as Role })}>{Object.entries(roleLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></td>
                <td><Select aria-label={`Department of ${fullName(p)}`} className="w-44" value={p.department_id ?? ""} onChange={(e) => update.mutate({ id: p.id, department_id: e.target.value || null })}><option value="">None</option>{departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={total} onPage={setPage} />
        </>
      )}</QueryView>
      <ConfirmDialog open={!!changing} onClose={() => setChanging(null)} variant="default" pending={update.isPending} title="Change role?"
        description={changing ? `${fullName(changing.person)} becomes ${roleLabels[changing.role].toLowerCase()} and gets that access straight away.` : ""} action="Change role"
        onConfirm={() => changing && update.mutate({ id: changing.person.id, role: changing.role })} />
    </>
  );
}
