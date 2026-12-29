import type { Application, Pass } from "@/lib/database.types";
import { daysUntil, todayIN } from "@/lib/utils";

type Dates = Pick<Pass, "status" | "start_date" | "end_date">;
const OPEN = ["applied", "reviewed", "changes_requested", "approved", "paid"];

/** The pass in use today, otherwise the next one to start. */
export function currentPass<T extends Dates>(passes: T[], today = todayIN()): T | undefined {
  return passes.filter((p) => p.status === "active" && p.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
}

export const isOpen = (application?: Pick<Application, "status">) => !!application && OPEN.includes(application.status);

/** Whether the student can apply now. submit_application enforces the same 15-day rule. */
export function canApply(application: Pick<Application, "status"> | undefined, passes: Dates[], today = todayIN()): boolean {
  if (application?.status === "changes_requested") return true;
  if (isOpen(application)) return false;
  return passes.every((p) => p.status !== "active" || daysUntil(p.end_date, today) <= 15);
}
