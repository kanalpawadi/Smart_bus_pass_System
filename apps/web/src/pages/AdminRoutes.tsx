import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Empty, Field, PageHeader, QueryView, StatusBadge, Table } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Bus, Route, Stop } from "@/lib/database.types";
import { supabase, unwrap } from "@/lib/supabase";
import { routeSchema } from "@/lib/validations";

type Row = Route & { stops: Stop[]; buses: Bus[] };

function useSave(done?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (work: () => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>) => {
      const result = await work();
      if (result.error?.code === "23505") throw new Error("That code is already in use");
      if (result.error?.code === "23503") throw new Error("It is used by existing applications or passes, so it cannot be deleted");
      unwrap(result);
    },
    onSuccess: () => { toast.success("Saved"); done?.(); return queryClient.invalidateQueries({ queryKey: ["admin-routes"] }); },
  });
}

export default function AdminRoutes() {
  const [editing, setEditing] = React.useState<Row | "new" | null>(null);
  const [detailsId, setDetailsId] = React.useState<string | null>(null);
  const save = useSave();
  const query = useQuery({
    queryKey: ["admin-routes"],
    queryFn: async () => unwrap<Row[]>(await supabase.from("routes").select("*, stops(*), buses(*)").order("name")),
  });
  const details = query.data?.find((r) => r.id === detailsId);
  return (
    <>
      <PageHeader title="Routes & buses"><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add route</Button></PageHeader>
      <QueryView query={query}>{(rows) => rows.length === 0 ? <Empty>No routes yet.</Empty> : (
        <Table head={["Route", "From and to", "Seats", "Stops", "Buses", "Status", ""]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}<span className="block text-xs text-muted-foreground">{r.code}</span></td><td>{r.origin} to {r.destination}</td><td>{r.total_seats}</td><td>{r.stops.length}</td><td>{r.buses.length}</td>
              <td><StatusBadge info={r.active ? { label: "Running", tone: "success" } : { label: "Stopped", tone: "neutral" }} /></td>
              <td><div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setDetailsId(r.id)}>Stops & buses</Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(r)}>Edit</Button>
                <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate(() => supabase.from("routes").update({ active: !r.active }).eq("id", r.id))}>{r.active ? "Stop" : "Restart"}</Button>
              </div></td>
            </tr>
          ))}
        </Table>
      )}</QueryView>
      {editing && <RouteDialog route={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {details && <DetailsDialog route={details} onClose={() => setDetailsId(null)} />}
    </>
  );
}

function RouteDialog({ route, onClose }: { route: Row | null; onClose: () => void }) {
  const save = useSave(onClose);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(routeSchema),
    defaultValues: { name: route?.name ?? "", code: route?.code ?? "", origin: route?.origin ?? "", destination: route?.destination ?? "", total_seats: String(route?.total_seats ?? 40) },
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
      <DialogHeader><DialogTitle>{route ? "Edit route" : "Add route"}</DialogTitle><DialogDescription>Students can choose a route once it has stops and a fee.</DialogDescription></DialogHeader>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => save.mutate(() => route ? supabase.from("routes").update(v).eq("id", route.id) : supabase.from("routes").insert(v)))}>
        <div className="grid grid-cols-[1fr_7rem] gap-4"><Field label="Name" error={errors.name?.message}><Input {...register("name")} /></Field><Field label="Code" error={errors.code?.message}><Input {...register("code")} /></Field></div>
        <div className="grid grid-cols-2 gap-4"><Field label="From" error={errors.origin?.message}><Input {...register("origin")} /></Field><Field label="To" error={errors.destination?.message}><Input {...register("destination")} /></Field></div>
        <Field label="Seats" error={errors.total_seats?.message}><Input type="number" min={1} {...register("total_seats")} /></Field>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>Save route</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  );
}

function DetailsDialog({ route, onClose }: { route: Row; onClose: () => void }) {
  const [stop, setStop] = React.useState("");
  const [bus, setBus] = React.useState("");
  const save = useSave();
  const stops = [...route.stops].sort((a, b) => a.sequence - b.sequence);
  const add = (e: React.FormEvent, work: Parameters<typeof save.mutate>[0], clear: () => void) => { e.preventDefault(); save.mutate(work, { onSuccess: clear }); };
  const item = (table: "stops" | "buses", id: string, label: string) => (
    <li key={id} className="flex items-center justify-between py-1.5 pl-3 pr-1 text-sm">{label}<Button size="sm" variant="ghost" aria-label={`Delete ${label}`} disabled={save.isPending} onClick={() => save.mutate(() => supabase.from(table).delete().eq("id", id))}><Trash2 className="h-4 w-4" /></Button></li>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
      <DialogHeader><DialogTitle>{route.name}</DialogTitle><DialogDescription>Stops in travel order, and the buses on this route.</DialogDescription></DialogHeader>
      <section className="space-y-2"><h3 className="text-sm font-medium">Stops</h3>
        <ul className="divide-y rounded-md border">{stops.map((s) => item("stops", s.id, s.name))}</ul>
        <form className="flex gap-2" onSubmit={(e) => add(e, () => supabase.from("stops").insert({ route_id: route.id, name: stop.trim(), sequence: (stops.at(-1)?.sequence ?? 0) + 1 }), () => setStop(""))}><Input aria-label="New stop" placeholder="New stop" maxLength={80} value={stop} onChange={(e) => setStop(e.target.value)} /><Button type="submit" variant="outline" disabled={!stop.trim() || save.isPending}>Add stop</Button></form>
      </section>
      <section className="space-y-2"><h3 className="text-sm font-medium">Buses</h3>
        <ul className="divide-y rounded-md border">{route.buses.map((b) => item("buses", b.id, b.bus_number))}</ul>
        <form className="flex gap-2" onSubmit={(e) => add(e, () => supabase.from("buses").insert({ route_id: route.id, bus_number: bus.trim().toUpperCase() }), () => setBus(""))}><Input aria-label="New bus number" placeholder="KA-01-AB-1234" maxLength={20} value={bus} onChange={(e) => setBus(e.target.value)} /><Button type="submit" variant="outline" disabled={!bus.trim() || save.isPending}>Add bus</Button></form>
      </section>
    </DialogContent></Dialog>
  );
}
