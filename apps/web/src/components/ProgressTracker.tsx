import { Check } from "lucide-react";
import type { ApplicationStatus } from "@/lib/database.types";
import { cn } from "@/lib/utils";

const steps = ["Submitted", "Review", "Payment", "Pass"];
/** The step being waited on. Closed applications have none. */
const current: Partial<Record<ApplicationStatus, number>> = {
  changes_requested: 0, applied: 1, reviewed: 1, approved: 2, paid: 3, pass_ready: 4,
};

export function ProgressTracker({ status }: { status: ApplicationStatus }) {
  const at = current[status];
  if (at === undefined) return null;
  return (
    <ol aria-label="Progress" className="flex">
      {steps.map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-xs">
          {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-3.5 h-0.5 w-full", i <= at ? "origin-left animate-grow bg-primary" : "bg-border")} style={{ animationDelay: `${i * 250}ms` }} />}
          <span style={{ animationDelay: `${i * 250}ms` }} className={cn("relative z-10 animate-pop grid h-7 w-7 place-items-center rounded-full border-2 font-semibold",
            i < at ? "border-primary bg-primary text-primary-foreground" : i === at ? "border-highlight bg-card" : "border-border bg-card text-muted-foreground")}>
            {i === at && <span aria-hidden className="absolute -inset-1.5 animate-pulse rounded-full border-2 border-highlight/50" />}
            {i < at ? <Check className="h-4 w-4" /> : i + 1}
          </span>
          <span className={i === at ? "font-semibold" : "text-muted-foreground"}>{label}{i < at && <span className="sr-only"> done</span>}</span>
        </li>
      ))}
    </ol>
  );
}
