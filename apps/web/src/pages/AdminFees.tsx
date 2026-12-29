import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Empty, Field, PageHeader, QueryView, StatusBadge, Table } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Fee, Route } from "@/lib/database.types";
import { supabase, unwrap } from "@/lib/supabase";
import { formatMoney, months } from "@/lib/utils";
import { feeSchema } from "@/lib/validations";

type Row = Fee & { routes: Route };

export default function AdminFees() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<Row | "new" | null>(null);
  const query = useQuery({
    queryKey: ["admin-fees"],
    queryFn: async () => unwrap<Row[]>(await supabase.from("fees").select("*, routes(*)").order("duration_months")).sort((a, b) => a.routes.name.localeCompare(b.routes.name) || a.duration_months - b.duration_months),
  });
  const save = useMutation({
    mutationFn: async ({ id, ...fee }: Partial<Fee>) => {
      const result = id ? await supabase.from("fees").update(fee).eq("id", id) : await supabase.from("fees").insert(fee);
      if (result.error?.code === "23505") throw new Error("This route already has a fee for that duration. Edit it instead.");
      unwrap(result);
    },
    onSuccess: () => { setEditing(null); toast.success("Fee saved"); return queryClient.invalidateQueries({ queryKey: ["admin-fees"] }); },
  });
  return (
    <>
      <PageHeader title="Fees" description="Changes apply to new applications. Existing ones keep the fee they were sent with."><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add fee</Button></PageHeader>
      <QueryView query={query}>{(rows) => rows.length === 0 ? <Empty>No fees yet.</Empty> : (
        <Table head={["Route", "Duration", "Amount", "Status", ""]}>
          {rows.map((f) => (
            <tr key={f.id}>
              <td>{f.routes.name}</td><td>{months(f.duration_months)}</td><td className="tabular-nums">{formatMoney(f.amount_paise)}</td>
              <td><StatusBadge info={f.active ? { label: "Offered", tone: "success" } : { label: "Not offered", tone: "neutral" }} /></td>
              <td><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setEditing(f)}>Edit</Button><Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate({ id: f.id, active: !f.active })}>{f.active ? "Stop offering" : "Offer"}</Button></div></td>
            </tr>
          ))}
        </Table>
      )}</QueryView>
      {editing && <FeeDialog fee={editing === "new" ? null : editing} pending={save.isPending} onClose={() => setEditing(null)} onSave={(v) => save.mutate(v)} />}
    </>
  );
}

function FeeDialog({ fee, pending, onClose, onSave }: { fee: Row | null; pending: boolean; onClose: () => void; onSave: (fee: Partial<Fee>) => void }) {
  const routes = useQuery({ queryKey: ["route-names"], queryFn: async () => unwrap<Route[]>(await supabase.from("routes").select("*").order("name")) });
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(feeSchema),
    defaultValues: { route_id: fee?.route_id ?? "", duration_months: String(fee?.duration_months ?? ""), amount: fee ? String(fee.amount_paise / 100) : "" },
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
      <DialogHeader><DialogTitle>{fee ? "Edit fee" : "Add fee"}</DialogTitle><DialogDescription>{fee ? `${fee.routes.name}, ${months(fee.duration_months)}` : "One fee per route and duration."}</DialogDescription></DialogHeader>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => {
        const amount_paise = Math.round(v.amount * 100);
        onSave(fee ? { id: fee.id, amount_paise } : { route_id: v.route_id, duration_months: v.duration_months, amount_paise });
      })}>
        {!fee && <>
          <Field label="Route" error={errors.route_id?.message}><Select {...register("route_id")}><option value="">Choose…</option>{routes.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label="Months" error={errors.duration_months?.message}><Input type="number" min={1} {...register("duration_months")} /></Field>
        </>}
        <Field label="Amount in rupees" error={errors.amount?.message}><Input type="number" min={1} step="0.01" {...register("amount")} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>Save fee</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  );
}
