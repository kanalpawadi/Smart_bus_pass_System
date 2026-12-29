
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = {
  default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
  secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
  destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90",
  outline: "border-input bg-background",
  success: "border-transparent bg-emerald-500/10 text-emerald-800 border-emerald-200 dark:text-emerald-400 dark:border-emerald-800/50 dark:bg-emerald-500/5",
  warning: "border-transparent bg-amber-500/10 text-amber-800 border-amber-200 dark:text-amber-400 dark:border-amber-800/50 dark:bg-amber-500/5",
  danger: "bg-rose-500/10 text-rose-700 border-rose-200 dark:text-rose-300 dark:border-rose-800/50",
  neutral: "border-input bg-muted text-muted-foreground",
  info: "bg-teal-600/10 text-teal-800 border-teal-300 dark:text-teal-300 dark:border-teal-800",
} as const;

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof badgeVariants;
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ className, variant, ...props }, ref) => (
  <span ref={ref} className={cn(
    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    badgeVariants[variant ?? "default"], className,
  )} {...props} />
));
Badge.displayName = "Badge";
export { Badge, badgeVariants };
