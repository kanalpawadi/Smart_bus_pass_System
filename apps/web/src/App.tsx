import { lazy, Suspense } from "react";
import { createBrowserRouter, type RouteObject, RouterProvider } from "react-router-dom";
import { GuestLayout, Layout, RequireRole } from "@/components/layout/Layout";
import { Toaster } from "@/components/ui/toaster";
import Apply from "@/pages/Apply";
import Dashboard from "@/pages/Dashboard";
import Login from "@/pages/Login";
import MyPass from "@/pages/MyPass";
import NotFound from "@/pages/NotFound";
import Payments from "@/pages/Payments";
import Profile from "@/pages/Profile";
import Register from "@/pages/Register";
import { ForgotPassword, ResetPassword } from "@/pages/ResetPassword";

// Students never open the staff pages, so those load on demand.
const page = (path: string, load: () => Promise<{ default: React.ComponentType }>): RouteObject => {
  const Page = lazy(load);
  return { path, element: <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading…</p>}><Page /></Suspense> };
};

const router = createBrowserRouter([
  {
    element: <GuestLayout />,
    children: [
      { path: "login", element: <Login /> },
      { path: "register", element: <Register /> },
      { path: "forgot-password", element: <ForgotPassword /> },
    ],
  },
  { path: "reset-password", element: <ResetPassword /> },
  {
    path: "/",
    element: <Layout />,
    children: [
      { path: "profile", element: <Profile /> },
      {
        element: <RequireRole roles={["student"]} />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: "dashboard", element: <Dashboard /> },
          { path: "apply", element: <Apply /> },
          { path: "my-pass", element: <MyPass /> },
          { path: "payments", element: <Payments /> },
        ],
      },
      {
        element: <RequireRole roles={["faculty_admin", "super_admin"]} />,
        children: [
          page("faculty/applications", () => import("@/pages/FacultyApplications")),
          page("faculty/verify", () => import("@/pages/FacultyVerify")),
        ],
      },
      {
        element: <RequireRole roles={["conductor", "faculty_admin", "super_admin"]} />,
        children: [page("conductor/scan", () => import("@/pages/ConductorScan"))],
      },
      {
        element: <RequireRole roles={["super_admin"]} />,
        children: [
          page("admin/dashboard", () => import("@/pages/AdminDashboard")),
          page("admin/users", () => import("@/pages/AdminUsers")),
          page("admin/routes", () => import("@/pages/AdminRoutes")),
          page("admin/fees", () => import("@/pages/AdminFees")),
          page("admin/payments", () => import("@/pages/AdminPayments")),
          page("admin/reports", () => import("@/pages/AdminReports")),
          page("admin/audit", () => import("@/pages/AdminAudit")),
          page("admin/settings", () => import("@/pages/AdminSettings")),
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return <><RouterProvider router={router} /><Toaster /></>;
}
