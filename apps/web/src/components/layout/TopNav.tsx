import { Menu, Moon, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import type { Profile } from "@/lib/database.types";
import { fullName } from "@/lib/utils";
import { useTheme } from "@/providers/theme-provider";
import { roleLabels } from "./nav";
import { NotificationBell } from "./NotificationBell";

export function TopNav({ profile, onMenuToggle }: { profile: Profile; onMenuToggle: () => void }) {
  const { signOut } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const dark = resolvedTheme === "dark";
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-background px-4 lg:pl-[16.5rem]">
      <button onClick={onMenuToggle} className="rounded-md p-2 text-muted-foreground hover:bg-accent lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      <span className="flex-1" />
      <button onClick={() => setTheme(dark ? "light" : "dark")} className="rounded-md p-2 text-muted-foreground hover:bg-accent" aria-label={dark ? "Use light theme" : "Use dark theme"}>
        {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>
      <NotificationBell />
      <DropdownMenu>
        <DropdownMenuTrigger className="ml-1 flex items-center gap-2 rounded-full p-1 text-left hover:bg-accent" aria-label="Account menu">
          <Avatar className="h-8 w-8 bg-muted text-xs">
            <AvatarImage src={profile.photo_url ?? undefined} alt="" />
            <AvatarFallback>{(profile.first_name?.[0] ?? "") + (profile.last_name?.[0] ?? "") || "?"}</AvatarFallback>
          </Avatar>
          <span className="hidden pr-2 leading-tight sm:block">
            <span className="block text-sm font-medium">{fullName(profile)}</span>
            <span className="block text-xs text-muted-foreground">{roleLabels[profile.role]}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => navigate("/profile")}>Profile</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
