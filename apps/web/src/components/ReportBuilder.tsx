import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink } from "lucide-react";
import * as React from "react";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { downloadFile } from "@/lib/files";
import { fetchReport } from "@/lib/report-data";
import type { ReportSection } from "@/lib/report-pdf";
import { cn, formatDateTimeIN, todayIN } from "@/lib/utils";

const choices: [ReportSection, string, string][] = [
  ["summary", "Summary", "Totals at a glance"], ["fees", "Fees per month", "A chart and a table"],
  ["routes", "Routes and seats", "Seats and fees for each route"], ["payments", "Payment list", "Every payment in the period"],
];

export function ReportBuilder({ initialSpan, onClose }: { initialSpan: number; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Create a PDF report</DialogTitle>
          <DialogDescription>Choose what goes in. The preview updates as you choose.</DialogDescription>
        </DialogHeader>
        <Builder initialSpan={initialSpan} />
      </DialogContent>
    </Dialog>
  );
}

function Builder({ initialSpan }: { initialSpan: number }) {
  const [span, setSpan] = React.useState(initialSpan);
  const [sections, setSections] = React.useState<ReportSection[]>(choices.map(([key]) => key));
  const data = useQuery({ queryKey: ["report-data", span], queryFn: () => fetchReport(span), staleTime: 0 });
  const pdf = useQuery({
    queryKey: ["report-pdf", span, sections, data.dataUpdatedAt], enabled: !!data.data && sections.length > 0, staleTime: Infinity, gcTime: 0,
    queryFn: async () => {
      const { buildReportPdf } = await import("@/lib/report-pdf"); // the PDF library is large
      return buildReportPdf(data.data!, sections, formatDateTimeIN(new Date().toISOString()));
    },
  });
  const ready = sections.length > 0 ? pdf.data : undefined;
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    if (!ready) { setUrl(undefined); return; }
    const made = URL.createObjectURL(new Blob([ready], { type: "application/pdf" }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [ready]);
  const error = data.error ?? pdf.error;

  return (
    <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
      <div className="space-y-5">
        <Field label="Period">
          <Select value={span} onChange={(e) => setSpan(Number(e.target.value))}>{[1, 3, 6, 12, 24].map((n) => <option key={n} value={n}>{n === 1 ? "This month" : `Last ${n} months`}</option>)}</Select>
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Sections</legend>
          {choices.map(([key, label, hint]) => {
            const on = sections.includes(key);
            return (
              <label key={key} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", on ? "border-primary bg-primary/10" : "hover:border-primary/40")}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={on} onChange={() => setSections((s) => (on ? s.filter((k) => k !== key) : [...s, key]))} />
                <span><span className="block font-medium">{label}</span><span className="text-xs text-muted-foreground">{hint}</span></span>
              </label>
            );
          })}
        </fieldset>
        <div className="grid gap-2">
          <Button disabled={!ready} onClick={() => ready && downloadFile(`bus-pass-report-${todayIN()}.pdf`, ready, "application/pdf")}><Download className="h-4 w-4" /> Download PDF</Button>
          <Button variant="outline" disabled={!url} onClick={() => url && window.open(url, "_blank")}><ExternalLink className="h-4 w-4" /> Open in a new tab</Button>
        </div>
      </div>
      {error ? (
        <div role="alert" className="space-y-3 self-start rounded-lg border p-6 text-center text-sm"><p>Could not make the report: {error.message}</p><Button variant="outline" size="sm" onClick={() => (data.error ? data.refetch() : pdf.refetch())}>Try again</Button></div>
      ) : sections.length === 0 ? (
        <p className="grid min-h-40 place-items-center rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Choose at least one section.</p>
      ) : !navigator.pdfViewerEnabled ? (
        <p className="grid min-h-24 place-items-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">This browser cannot show a PDF here. Download it to read it.</p>
      ) : url ? (
        <iframe key={url} src={`${url}#toolbar=0&view=FitH`} title="Report preview" className="hidden h-[65dvh] w-full animate-pop rounded-lg border bg-white md:block" />
      ) : <Skeleton className="hidden h-[65dvh] md:block" />}
    </div>
  );
}
