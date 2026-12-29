import { NavLink } from "react-router-dom";
import type { Role } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import { navByRole } from "./nav";

export function BottomNav({ role }: { role: Role }) {
  const items = navByRole[role].slice(0, 4);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
      {items.map(({ href, label, icon: Icon }) => (
        <NavLink key={href} to={href} className={({ isActive }) => cn(
          "flex flex-1 flex-col items-center gap-1 border-t-2 py-2 text-xs transition active:scale-95", isActive ? "border-highlight font-medium text-primary" : "border-transparent text-muted-foreground")}>
          <Icon className="h-5 w-5" /> {label}
        </NavLink>
      ))}
    </nav>
  );
}
