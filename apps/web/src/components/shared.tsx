import type { UseQueryResult } from "@tanstack/react-query";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PAGE_SIZE } from "@/lib/queries";
import type { StatusInfo } from "@/lib/status";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  React.useEffect(() => { document.title = `${title} · Bus Pass`; }, [title]);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export const StatusBadge = ({ info }: { info: StatusInfo }) => <Badge variant={info.tone} className="whitespace-nowrap">{info.label}</Badge>;

/** Shows loading and error states, and the children once there is data. */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => React.ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <div role="alert" className="space-y-3 rounded-lg border p-6 text-center">
        <p className="text-sm">Could not load this: {query.error.message}</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()}>Try again</Button>
      </div>
    );
  }
  return <div className="space-y-3" aria-busy="true" aria-label="Loading"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>;
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>;

type Parent = React.ReactElement<{ children?: React.ReactNode }>;

/** Rows become cards on phones and tablets. With keep, a small table stays a table. */
export function Table({ head, keep, children }: { head: string[]; keep?: boolean; children: React.ReactNode }) {
  // Explicit roles, because turning rows into cards would otherwise hide the table from screen readers.
  const rows = keep ? children : React.Children.map(children, (row) => React.isValidElement(row) ? React.cloneElement(row as Parent, { role: "row" } as object,
    React.Children.toArray((row as Parent).props.children).map((cell, i) => React.isValidElement(cell)
      ? React.cloneElement(cell as Parent, { role: "cell", "data-label": head[i] } as object, <div>{(cell as Parent).props.children}</div>) : cell)) : row);
  return (
    <div className={keep ? "overflow-x-auto rounded-lg border bg-card" : "lg:overflow-x-auto lg:rounded-lg lg:border lg:bg-card"}>
      <table role="table" className={cn("w-full text-sm [&_td]:px-3 [&_td]:py-3 sm:[&_td]:px-4 [&_tbody_tr]:border-t [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-accent/50", !keep && "stack-table")}>
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr role="row">{head.map((h) => <th key={h} role="columnheader" className="whitespace-nowrap px-3 py-2.5 font-medium sm:px-4">{h || <span className="sr-only">Actions</span>}</th>)}</tr>
        </thead>
        <tbody role="rowgroup">{rows}</tbody>
      </table>
    </div>
  );
}

export function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  if (total <= PAGE_SIZE) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>{page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button variant="outline" size="sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

/** A label, its control and its error, tied together for screen readers. */
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactElement }) {
  const id = React.useId();
  const note = error ?? hint;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note && <p id={`${id}-note`} className={error ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>{note}</p>}
    </div>
  );
}

/** Asks before something that is hard to undo. With reasonLabel, a reason is required. */
export function ConfirmDialog({ open, onClose, title, description, action, reasonLabel, variant = "destructive", pending, onConfirm }: {
  open: boolean; onClose: () => void; title: string; description: string; action: string; reasonLabel?: string;
  variant?: ButtonProps["variant"]; pending?: boolean; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = React.useState("");
  React.useEffect(() => { if (open) setReason(""); }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        {reasonLabel && (
          <Field label={reasonLabel}>
            <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </Field>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant={variant} disabled={pending || (!!reasonLabel && !reason.trim())} onClick={() => onConfirm(reason.trim())}>{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
