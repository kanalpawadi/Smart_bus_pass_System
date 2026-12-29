import * as React from "react";
import { Empty, PageHeader, Pager, QueryView, Table } from "@/components/shared";
import { Select } from "@/components/ui/select";
import type { AuditLog, Profile } from "@/lib/database.types";
import { usePage } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { formatDateTimeIN, fullName } from "@/lib/utils";

type Row = AuditLog & { actor: Profile | null };
const tables = ["applications", "passes", "payments", "profiles", "routes", "stops", "buses", "fees", "departments"];
const verbs: Record<string, string> = { insert: "Added", update: "Changed", delete: "Deleted" };
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "empty" : String(v));

function changes({ old_data: before, new_data: after }: AuditLog): string {
  if (!before || !after) {
    const row = after ?? before ?? {};
    return show(row.name ?? row.bus_number ?? row.status ?? "");
  }
  return Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]) && k !== "reviewed_at")
    .map((k) => `${k.replace(/_/g, " ")}: ${show(before[k])} → ${show(after[k])}`).join(", ");
}

export default function AdminAudit() {
  const [table, setTable] = React.useState("");
  const [page, setPage] = React.useState(0);
  const query = usePage<Row>(["audit", table], page, () => {
    const q = supabase.from("audit_logs").select("*, actor:profiles!actor_id(first_name, last_name)", { count: "exact" });
    return (table ? q.eq("table_name", table) : q).order("created_at", { ascending: false });
  });
  return (
    <>
      <PageHeader title="Audit log"><Select aria-label="Table" className="w-44" value={table} onChange={(e) => { setTable(e.target.value); setPage(0); }}><option value="">Everything</option>{tables.map((t) => <option key={t}>{t}</option>)}</Select></PageHeader>
      <QueryView query={query}>{({ rows, total }) => rows.length === 0 ? <Empty>Nothing recorded yet.</Empty> : (
        <>
          <Table head={["When", "Who", "What", "Details"]}>
            {rows.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{formatDateTimeIN(l.created_at)}</td><td className="whitespace-nowrap">{l.actor ? fullName(l.actor) : "System"}</td><td className="whitespace-nowrap">{verbs[l.action] ?? l.action} in {l.table_name}</td><td className="max-w-md break-words text-muted-foreground">{changes(l)}</td></tr>)}
          </Table>
          <Pager page={page} total={total} onPage={setPage} />
        </>
      )}</QueryView>
    </>
  );
}
