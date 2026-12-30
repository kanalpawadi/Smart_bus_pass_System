import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { NavLink } from "react-router-dom";
import type { Role } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import { navByRole } from "./nav";

function Brand() {
  return <span className="flex items-center gap-2 font-semibold"><img src="/bus.svg" alt="" className="h-6 w-6" /> Bus Pass</span>;
}

function Links({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-3">
      {navByRole[role].map(({ href, label, icon: Icon }) => (
        <NavLink key={href} to={href} onClick={onNavigate} className={({ isActive }) => cn(
          "flex items-center gap-3 rounded-lg px-3 py-3 text-sm lg:py-2 font-medium transition-all duration-150 [&_svg]:transition-transform hover:[&_svg]:scale-110",
          isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:translate-x-1 hover:text-accent-foreground",
        )}>
          <Icon className="h-4 w-4" /> {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function Sidebar({ role }: { role: Role }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-card lg:flex">
      <div className="flex h-14 items-center border-b px-5"><Brand /></div>
      <Links role={role} />
    </aside>
  );
}

export function MobileSidebar({ role, isOpen, onClose }: { role: Role; isOpen: boolean; onClose: () => void }) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] animate-drawer flex-col rounded-r-2xl border-r bg-card pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="flex h-14 items-center justify-between border-b px-5">
            <Dialog.Title asChild><div><Brand /></div></Dialog.Title>
            <Dialog.Close aria-label="Close menu" className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"><X className="h-5 w-5" /></Dialog.Close>
          </div>
          <Links role={role} onNavigate={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
