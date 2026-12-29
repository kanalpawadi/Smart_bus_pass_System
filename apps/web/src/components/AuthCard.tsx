import { BusFront } from "lucide-react";
import * as React from "react";

export function AuthCard({ title, description, footer, children }: { title: string; description: string; footer?: React.ReactNode; children: React.ReactNode }) {
  React.useEffect(() => { document.title = `${title} · Bus Pass`; }, [title]);
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#106549] p-12 text-[#fdfbf5] lg:flex">
        <span className="flex items-center gap-2 text-lg font-semibold"><BusFront className="h-6 w-6" /> Bus Pass</span>
        <p className="max-w-md text-4xl font-semibold leading-tight">Your college bus pass, on your phone.</p>
        <div aria-hidden className="relative h-20">
          <BusFront className="absolute bottom-3 h-12 w-12 animate-drive text-[#f8b133]" />
          <span className="absolute inset-x-0 bottom-0 border-b-4 border-dashed border-white/40" />
        </div>
      </aside>
      <main className="flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md animate-slide-up space-y-6">
          <div className="space-y-2">
            <img src="/bus.svg" alt="" className="h-10 w-10 lg:hidden" />
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
          {footer && <p className="text-center text-sm text-muted-foreground">{footer}</p>}
        </div>
      </main>
    </div>
  );
}
export const linkClass = "font-medium text-primary underline underline-offset-4";
