import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { CountUp } from "@/components/motion";
import { PageHeader, QueryView, Table } from "@/components/shared";
import type { Stats } from "@/lib/report-data";
import { rpc } from "@/lib/supabase";
import { formatMoney } from "@/lib/utils";


export default function AdminDashboard() {
  const query = useQuery({ queryKey: ["admin-stats"], queryFn: () => rpc<Stats>("admin_stats") });
  return (
    <>
      <PageHeader title="Dashboard" />
      <QueryView query={query}>{(s) => (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {([
              ["To review", s.awaiting_review, "/faculty/applications"], ["Awaiting payment", s.awaiting_payment, "/faculty/applications"],
              ["Active passes", s.active_passes, "/faculty/verify"], ["Students", s.students, "/admin/users"], ["Collected", s.collected_paise, "/admin/reports"],
            ] as const).map(([label, value, to], i) => (
              <Link key={label} to={to} style={{ animationDelay: `${i * 80}ms` }} className="group animate-slide-up rounded-lg border bg-card p-4 transition duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg"><span className="flex items-center justify-between text-sm text-muted-foreground">{label}<ArrowRight className="h-4 w-4 opacity-0 transition group-hover:translate-x-1 group-hover:opacity-100" /></span><span className="mt-1 block text-2xl font-semibold"><CountUp value={value} format={label === "Collected" ? formatMoney : undefined} /></span></Link>
            ))}
          </div>
          <section>
            <h2 className="mb-3 font-medium">Seats by route</h2>
            <Table head={["Route", "Taken", "Left"]}>
              {s.routes.map((r, i) => {
                const taken = r.total_seats - r.seats_left;
                return (
                  <tr key={r.id}>
                    <td>{r.name} <span className="text-muted-foreground">({r.code})</span></td>
                    <td className="min-w-48"><div className="flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded bg-muted"><div className="h-full origin-left animate-grow rounded bg-primary transition-[width] duration-700" style={{ animationDelay: `${300 + i * 100}ms`, width: `${(100 * taken) / Math.max(1, r.total_seats)}%` }} /></div><span className="tabular-nums">{taken} of {r.total_seats}</span></div></td>
                    <td className="tabular-nums">{r.seats_left}</td>
                  </tr>
                );
              })}
            </Table>
          </section>
        </div>
      )}</QueryView>
    </>
  );
}
