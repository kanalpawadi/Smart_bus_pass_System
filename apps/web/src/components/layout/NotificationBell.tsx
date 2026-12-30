import * as Popover from "@radix-ui/react-popover";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { Notification } from "@/lib/database.types";
import { supabase, unwrap } from "@/lib/supabase";
import { cn, formatDateTimeIN } from "@/lib/utils";

export function NotificationBell() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => unwrap<Notification[]>(await supabase.from("notifications").select("*").eq("user_id", user!.id).order("sent_at", { ascending: false }).limit(20)),
    refetchInterval: 60_000,
  });
  const unread = items.filter((n) => !n.read).length;
  const markRead = useMutation({
    mutationFn: async () => unwrap(await supabase.from("notifications").update({ read: true, read_at: new Date().toISOString() }).eq("user_id", user!.id).eq("read", false)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  return (
    <Popover.Root onOpenChange={(open) => { if (!open && unread) markRead.mutate(); }}>
      <Popover.Trigger className="relative rounded-full p-2.5 text-white/90 hover:bg-white/15 lg:text-muted-foreground lg:hover:bg-accent" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unread}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="z-50 max-h-96 w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-lg">
          <p className="border-b px-4 py-3 text-sm font-semibold">Notifications</p>
          {items.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nothing yet</p>}
          <ul className="divide-y">
            {items.map((n) => (
              <li key={n.id} className={cn("px-4 py-3 text-sm", !n.read && "bg-primary/5")}>
                <p className="font-medium">{n.title}</p>
                <p className="text-muted-foreground">{n.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTimeIN(n.sent_at)}</p>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
