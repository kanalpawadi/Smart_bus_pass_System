import * as React from "react";
import { cn } from "@/lib/utils";

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts up to the value when it first appears, and on from there when it changes. */
export function CountUp({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = React.useState(() => (prefersStill() ? value : 0));
  const latest = React.useRef(shown);
  React.useEffect(() => {
    const from = latest.current, began = performance.now(), length = prefersStill() ? 0 : 900;
    let frame = requestAnimationFrame(function step(now) {
      const t = length ? Math.min(1, Math.max(0, now - began) / length) : 1;
      latest.current = Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      setShown(latest.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="tabular-nums">{format(shown)}</span>;
}

/** A ring that empties as the pass runs out. */
export function DaysRing({ left, total }: { left: number; total: number }) {
  const length = 2 * Math.PI * 34;
  const share = Math.min(1, Math.max(0, left / Math.max(1, total)));
  return (
    <div className="relative grid h-24 w-24 shrink-0 place-items-center">
      <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r="34" fill="none" strokeWidth="7" className="stroke-muted" />
        <circle cx="40" cy="40" r="34" fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={length}
          className={cn("animate-ring", left <= 15 ? "stroke-highlight" : "stroke-primary")}
          style={{ strokeDashoffset: length * (1 - share), "--ring-length": length } as React.CSSProperties} />
      </svg>
      <p className="text-center leading-tight"><span className="block text-2xl font-semibold"><CountUp value={left} /></span><span className="text-xs text-muted-foreground">{left === 1 ? "day left" : "days left"}</span></p>
    </div>
  );
}

/** Leans towards the mouse. Touch is left alone, so the QR code stays flat for scanning. */
export function Tilt({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const lean = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || prefersStill() || !ref.current) return;
    const box = ref.current.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5;
    ref.current.style.transform = `perspective(1000px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
  };
  return (
    <div onPointerMove={lean} onPointerLeave={() => { if (ref.current) ref.current.style.transform = ""; }}>
      <div ref={ref} className="transition-transform duration-200 ease-out">{children}</div>
    </div>
  );
}

/** A running clock: a screenshot of a pass stands still. */
export function LiveClock() {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time className="tabular-nums">{now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</time>;
}
