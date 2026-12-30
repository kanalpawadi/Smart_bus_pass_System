import { Menu } from "lucide-react";
import { NavLink } from "react-router-dom";
import type { Role } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import { navByRole } from "./nav";

const item = "flex min-w-0 flex-1 flex-col items-center gap-0.5 pb-2 pt-1.5 text-[0.6875rem] transition active:scale-95";
const pill = "grid h-7 w-14 max-w-full place-items-center rounded-full transition-colors duration-200";

/** The tab bar on phones and tablets. Roles with more pages than fit get a More tab. */
export function BottomNav({ role, onMore }: { role: Role; onMore: () => void }) {
  const items = navByRole[role];
  if (items.length < 2) return null;
  return (
    <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 select-none border-t bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:hidden">
      <div className="mx-auto flex max-w-xl px-1">
        {items.slice(0, 4).map(({ href, label, icon: Icon }) => (
          <NavLink key={href} to={href} className={({ isActive }) => cn(item, isActive ? "font-semibold text-primary" : "text-muted-foreground")}>
            {({ isActive }) => <><span className={cn(pill, isActive && "bg-primary/15")}><Icon className="h-5 w-5" /></span><span className="max-w-full truncate">{label}</span></>}
          </NavLink>
        ))}
        {items.length > 4 && <button onClick={onMore} className={cn(item, "text-muted-foreground")}><span className={pill}><Menu className="h-5 w-5" /></span>More</button>}
      </div>
    </nav>
  );
}
