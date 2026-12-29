import { BarChart3, Building2, Bus, ClipboardList, CreditCard, FileText, IndianRupee, LayoutDashboard, type LucideIcon, QrCode, ShieldCheck, Ticket, Users } from "lucide-react";
import type { Role } from "@/lib/database.types";

export interface NavItem { href: string; label: string; icon: LucideIcon }

export const roleLabels: Record<Role, string> = {
  student: "Student", faculty_admin: "Faculty", conductor: "Conductor", super_admin: "Administrator",
};

export const navByRole: Record<Role, NavItem[]> = {
  student: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/apply", label: "Apply", icon: FileText },
    { href: "/my-pass", label: "My pass", icon: Ticket },
    { href: "/payments", label: "Payments", icon: CreditCard },
  ],
  faculty_admin: [
    { href: "/faculty/applications", label: "Applications", icon: ClipboardList },
    { href: "/faculty/verify", label: "Passes", icon: Ticket },
    { href: "/conductor/scan", label: "Scan", icon: QrCode },
  ],
  conductor: [{ href: "/conductor/scan", label: "Scan", icon: QrCode }],
  super_admin: [
    { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/faculty/applications", label: "Applications", icon: ClipboardList },
    { href: "/faculty/verify", label: "Passes", icon: Ticket },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/routes", label: "Routes & buses", icon: Bus },
    { href: "/admin/fees", label: "Fees", icon: IndianRupee },
    { href: "/admin/payments", label: "Payments", icon: CreditCard },
    { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    { href: "/conductor/scan", label: "Scan", icon: QrCode },
    { href: "/admin/audit", label: "Audit log", icon: ShieldCheck },
    { href: "/admin/settings", label: "Settings", icon: Building2 },
  ],
};
export const homeFor = (role: Role) => navByRole[role][0].href;
