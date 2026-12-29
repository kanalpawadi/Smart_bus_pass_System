import { useMutation, useQuery } from "@tanstack/react-query";
import { BusFront, Download, Maximize2 } from "lucide-react";
import QRCode from "qrcode";
import { Link } from "react-router-dom";
import { LiveClock, Tilt } from "@/components/motion";
import { Empty, PageHeader, QueryView, StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { downloadFile } from "@/lib/files";
import { currentPass } from "@/lib/passes";
import { type MyPass as PassRow, useDepartments, useMyPasses } from "@/lib/queries";
import { passStatus } from "@/lib/status";
import { formatDateIN, fullName, shortCode, todayIN } from "@/lib/utils";

export default function MyPass() {
  const passes = useMyPasses();
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="My pass" />
      <QueryView query={passes}>{(rows) => {
        const current = currentPass(rows);
        const others = rows.filter((p) => p !== current);
        return (
          <>
            {current ? <PassCard pass={current} /> : <Empty>You do not have an active pass. <Link to="/apply" className="text-primary underline">Apply for one</Link></Empty>}
            {others.length > 0 && (
              <section className="mt-8">
                <h2 className="mb-3 text-sm font-medium">Other passes</h2>
                <ul className="divide-y rounded-lg border text-sm">
                  {others.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                      <span>{p.routes.name}<span className="block text-muted-foreground">{formatDateIN(p.start_date)} to {formatDateIN(p.end_date)}</span></span>
                      <StatusBadge info={p.status === "active" && p.start_date > todayIN() ? { label: "Upcoming", tone: "info" } : passStatus[p.status]} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        );
      }}</QueryView>
    </div>
  );
}

function PassCard({ pass }: { pass: PassRow }) {
  const { profile } = useAuth();
  const department = useDepartments().data?.find((d) => d.id === profile?.department_id)?.name ?? null;
  const qr = useQuery({ queryKey: ["qr", pass.token], queryFn: () => QRCode.toDataURL(pass.token, { margin: 1, width: 480 }), staleTime: Infinity });
  const download = useMutation({
    mutationFn: async () => {
      const { buildPassPdf } = await import("@/lib/pass-pdf"); // the PDF library is large
      downloadFile("bus-pass.pdf", await buildPassPdf({
        name: fullName(profile), studentId: profile?.student_id ?? null, department, photo: profile?.photo_url ?? null,
        route: pass.routes.name, stop: pass.stops.name, startDate: pass.start_date, endDate: pass.end_date, token: pass.token,
      }), "application/pdf");
    },
  });
  const upcoming = pass.start_date > todayIN();
  return (
    <Tilt><Card className="animate-pop overflow-hidden shadow-lg">
      <div className="relative flex overflow-hidden items-center justify-between border-b-4 border-highlight bg-primary px-6 py-4 text-primary-foreground">
        <span className="font-semibold">College bus pass</span><span className="flex items-center gap-2 text-sm">
          {!upcoming && <span aria-hidden className="relative flex h-2.5 w-2.5"><span className="absolute h-full w-full animate-ping rounded-full bg-highlight opacity-75" /><span className="h-2.5 w-2.5 rounded-full bg-highlight" /></span>}
          {upcoming ? "Upcoming" : "Active"}
        </span>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/4 animate-sheen motion-reduce:hidden bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      </div>
      <CardContent className="space-y-5 pt-6">
        <div className="flex items-center gap-4">
          {profile?.photo_url && <img src={profile.photo_url} alt="" className="h-16 w-16 rounded-lg object-cover" />}
          <div><p className="font-semibold">{fullName(profile)}</p><p className="text-sm text-muted-foreground">{[profile?.student_id, department].filter(Boolean).join(" · ")}</p></div>
        </div>
        <div className="text-center">
          {qr.data && (
            <Dialog>
              <DialogTrigger className="group mx-auto block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <img src={qr.data} alt="Pass QR code" className="w-60 rounded-xl border-2 border-highlight/60 bg-white p-2 transition duration-200 group-hover:scale-[1.03] group-hover:shadow-lg" />
                <span className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground"><Maximize2 className="h-3 w-3" /> Tap to enlarge</span>
              </DialogTrigger>
              <DialogContent className="max-w-md bg-white text-center text-black">
                <DialogTitle>Show this to the conductor</DialogTitle>
                <DialogDescription className="text-neutral-600">Turn your screen brightness up if it does not scan.</DialogDescription>
                <img src={qr.data} alt="Enlarged pass QR code" className="w-full animate-pop [image-rendering:pixelated]" />
              </DialogContent>
            </Dialog>
          )}
          <p className="mt-2 font-mono text-lg font-semibold tracking-widest">{shortCode(pass.token)}</p>
        </div>
        {!upcoming && (
          <div className="relative h-11 overflow-hidden rounded-lg bg-accent text-accent-foreground">
            <BusFront aria-hidden className="absolute top-3 h-5 w-5 animate-drive text-primary/50" />
            <p className="absolute inset-0 grid place-items-center text-sm font-semibold"><LiveClock /></p>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-4 text-sm [&_dt]:text-muted-foreground [&_dd]:font-medium">
          <div><dt>Route</dt><dd>{pass.routes.name}</dd></div><div><dt>Stop</dt><dd>{pass.stops.name}</dd></div>
          <div><dt>Valid from</dt><dd>{formatDateIN(pass.start_date)}</dd></div><div><dt>Valid until</dt><dd>{formatDateIN(pass.end_date)}</dd></div>
        </dl>
        <Button className="w-full" disabled={download.isPending} onClick={() => download.mutate()}><Download className="h-4 w-4" /> Download PDF</Button>
      </CardContent>
    </Card></Tilt>
  );
}
