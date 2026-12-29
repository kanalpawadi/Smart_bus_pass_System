import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Empty, Field, PageHeader, QueryView } from "@/components/shared";
import { StopLine } from "@/components/StopLine";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import type { Fee, Route, Stop } from "@/lib/database.types";
import { canApply, isOpen } from "@/lib/passes";
import { useMyApplications, useMyPasses } from "@/lib/queries";
import { rpc, supabase, unwrap } from "@/lib/supabase";
import { cn, formatMoney, months } from "@/lib/utils";

type RouteOption = Route & { stops: Stop[]; fees: Fee[]; seatsLeft: number };

export default function Apply() {
  const applications = useMyApplications();
  const passes = useMyPasses();
  const routes = useQuery({
    queryKey: ["route-options"],
    staleTime: 0,
    queryFn: async () => {
      const [rows, seats] = await Promise.all([
        supabase.from("routes").select("*, stops(*), fees(*)").eq("active", true).order("name").then((r) => unwrap<RouteOption[]>(r)),
        rpc<{ route_id: string; seats_left: number }[]>("route_availability"),
      ]);
      return rows.map((r) => ({
        ...r,
        stops: [...r.stops].sort((a, b) => a.sequence - b.sequence),
        fees: r.fees.filter((f) => f.active).sort((a, b) => a.duration_months - b.duration_months),
        seatsLeft: seats.find((s) => s.route_id === r.id)?.seats_left ?? 0,
      }));
    },
  });
  const latest = applications.data?.[0];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={latest?.status === "changes_requested" ? "Update your application" : "Apply for a bus pass"} />
      <QueryView query={applications}>{([application]) => (
        <QueryView query={passes}>{(passRows) => {
          if (!canApply(application, passRows)) {
            return <Card><CardContent className="space-y-4 pt-6 text-sm">
              <p>{isOpen(application) ? "You already have an application in progress." : "You already hold a pass. You can renew it in its last 15 days."}</p>
              <Button asChild variant="outline"><Link to="/dashboard">Back to dashboard</Link></Button>
            </CardContent></Card>;
          }
          return <QueryView query={routes}>{(options) => options.length
            ? <ApplyForm options={options} notes={application?.status === "changes_requested" ? application.admin_notes : null} />
            : <Empty>No routes are open yet.</Empty>}</QueryView>;
        }}</QueryView>
      )}</QueryView>
    </div>
  );
}

function ApplyForm({ options, notes }: { options: RouteOption[]; notes: string | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [routeId, setRouteId] = React.useState("");
  const [stopId, setStopId] = React.useState("");
  const [duration, setDuration] = React.useState<number | null>(null);
  const route = options.find((r) => r.id === routeId);
  const fee = route?.fees.find((f) => f.duration_months === duration);

  const submit = useMutation({
    mutationFn: () => rpc("submit_application", { p_route_id: routeId, p_stop_id: stopId, p_duration_months: duration }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["my-applications"] });
      toast.success("Application sent to your department");
      navigate("/dashboard");
    },
  });
  return (
    <Card><CardContent className="space-y-6 pt-6">
      {notes && <p className="rounded-md bg-muted p-3 text-sm"><span className="font-medium">Requested change:</span> {notes}</p>}
      <Field label="Route" hint={route && `${route.origin} to ${route.destination} · ${route.seatsLeft} of ${route.total_seats} seats left`}>
        <Select value={routeId} onChange={(e) => { setRouteId(e.target.value); setStopId(""); setDuration(null); }}>
          <option value="">Choose a route</option>
          {options.map((r) => <option key={r.id} value={r.id} disabled={r.seatsLeft === 0}>{r.name}{r.seatsLeft === 0 ? " (full)" : ""}</option>)}
        </Select>
      </Field>
      {route && <StopLine key={route.id} stops={route.stops} value={stopId} onChange={setStopId} />}
      {route && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Duration</legend>
          {route.fees.length === 0 && <p className="text-sm text-muted-foreground">No fee is set for this route yet.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            {route.fees.map((f) => (
              <label key={f.id} className={cn("cursor-pointer rounded-lg border p-4 text-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", duration === f.duration_months ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary" : "hover:border-primary/40")}>
                <input type="radio" name="duration" className="sr-only" checked={duration === f.duration_months} onChange={() => setDuration(f.duration_months)} />
                <span className="block font-medium">{months(f.duration_months)}</span>
                <span className="text-muted-foreground">{formatMoney(f.amount_paise)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex items-center justify-between border-t pt-4">
        <p className="text-sm text-muted-foreground">{fee ? <>You pay <span className="font-semibold text-foreground">{formatMoney(fee.amount_paise)}</span> after approval</> : "You pay after approval"}</p>
        <Button disabled={!fee || !stopId || submit.isPending} onClick={() => submit.mutate()}>{submit.isPending ? "Sending…" : "Send application"}</Button>
      </div>
    </CardContent></Card>
  );
}
