import { BusFront } from "lucide-react";
import * as React from "react";

export function AuthCard({ title, description, footer, children }: { title: string; description: string; footer?: React.ReactNode; children: React.ReactNode }) {
  React.useEffect(() => { document.title = `${title} · Bus Pass`; }, [title]);
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <header className="relative overflow-hidden rounded-b-[2rem] bg-[#106549] px-6 pb-12 pt-[calc(1.75rem+env(safe-area-inset-top))] text-center text-[#fdfbf5] shadow-lg lg:hidden">
        <span className="flex items-center justify-center gap-2 text-2xl font-semibold"><BusFront className="h-8 w-8 text-[#f8b133]" /> Bus Pass</span>
        <span className="mt-1 block text-sm text-white/85">Your college bus pass, on your phone</span>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-9"><BusFront className="absolute bottom-2 h-6 w-6 animate-drive text-[#f8b133]" /><span className="absolute inset-x-0 bottom-1 border-b-2 border-dashed border-white/40" /></span>
      </header>
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#106549] p-12 text-[#fdfbf5] lg:flex">
        <span className="flex items-center gap-2 text-lg font-semibold"><BusFront className="h-6 w-6" /> Bus Pass</span>
        <p className="max-w-md text-4xl font-semibold leading-tight">Your college bus pass, on your phone.</p>
        <div aria-hidden className="relative h-20">
          <BusFront className="absolute bottom-3 h-12 w-12 animate-drive text-[#f8b133]" />
          <span className="absolute inset-x-0 bottom-0 border-b-4 border-dashed border-white/40" />
        </div>
      </aside>
      <main className="flex justify-center px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-7 sm:items-center lg:py-8">
        <div className="w-full max-w-md animate-slide-up space-y-6">
          <div className="space-y-2">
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
