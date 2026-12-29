import { BusFront } from "lucide-react";
import type { Stop } from "@/lib/database.types";
import { cn } from "@/lib/utils";

/** The route drawn as a line. Choosing a stop drives the bus to it. */
export function StopLine({ stops, value, onChange }: { stops: Stop[]; value: string; onChange: (id: string) => void }) {
  const chosen = stops.findIndex((s) => s.id === value);
  return (
    <fieldset className="animate-slide-up">
      <legend className="mb-2 text-sm font-medium">Stop</legend>
      {stops.length === 0 && <p className="text-sm text-muted-foreground">This route has no stops yet.</p>}
      <div className="relative">
        {stops.length > 1 && <span aria-hidden className="absolute bottom-6 left-[1.4375rem] top-6 w-0.5 bg-border" />}
        {chosen >= 0 && (
          <span aria-hidden className="absolute left-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform duration-500 ease-in-out" style={{ transform: `translateY(${chosen * 3}rem)` }}>
            <BusFront className="h-4 w-4" />
          </span>
        )}
        {stops.map((s) => (
          <label key={s.id} className={cn("relative flex h-12 cursor-pointer items-center gap-3 rounded-lg px-4 text-sm transition-colors hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", s.id === value && "font-semibold text-primary")}>
            <input type="radio" name="stop" className="sr-only" checked={s.id === value} onChange={() => onChange(s.id)} />
            <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border-2 border-highlight bg-card" />
            <span className="truncate pl-2">{s.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
