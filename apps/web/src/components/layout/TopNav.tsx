import { BusFront, Moon, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import type { Profile } from "@/lib/database.types";
import { fullName } from "@/lib/utils";
import { useTheme } from "@/providers/theme-provider";
import { roleLabels } from "./nav";
import { NotificationBell } from "./NotificationBell";

/** On phones and tablets this is a green app bar that runs up behind the status bar. */
export function TopNav({ profile }: { profile: Profile }) {
  const { signOut } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const dark = resolvedTheme === "dark";
  return (
    <header className="sticky top-0 z-30 flex min-h-14 select-none items-center gap-1 bg-[#106549] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] text-white shadow-md lg:border-b lg:bg-background lg:pl-[16.5rem] lg:pr-4 lg:text-foreground lg:shadow-none">
      <span className="flex flex-1 items-center gap-2 text-lg font-semibold"><span className="flex items-center gap-2 lg:hidden"><BusFront className="h-6 w-6 text-[#f8b133]" /> Bus Pass</span></span>
      <button onClick={() => setTheme(dark ? "light" : "dark")} className="rounded-full p-2.5 text-white/90 hover:bg-white/15 lg:text-muted-foreground lg:hover:bg-accent" aria-label={dark ? "Use light theme" : "Use dark theme"}>
        {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>
      <NotificationBell />
      <DropdownMenu>
        <DropdownMenuTrigger className="ml-1 flex items-center gap-2 rounded-full p-1 text-left hover:bg-white/15 lg:hover:bg-accent" aria-label="Account menu">
          <Avatar className="h-8 w-8 bg-muted text-xs text-foreground">
            <AvatarImage src={profile.photo_url ?? undefined} alt="" />
            <AvatarFallback>{(profile.first_name?.[0] ?? "") + (profile.last_name?.[0] ?? "") || "?"}</AvatarFallback>
          </Avatar>
          <span className="hidden pr-2 leading-tight sm:block">
            <span className="block text-sm font-medium">{fullName(profile)}</span>
            <span className="block text-xs text-white/80 lg:text-muted-foreground">{roleLabels[profile.role]}</span>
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
