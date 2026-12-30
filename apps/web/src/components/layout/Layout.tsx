import * as React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { InstallApp } from "@/components/InstallApp";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import type { Role } from "@/lib/database.types";
import { BottomNav } from "./BottomNav";
import { homeFor } from "./nav";
import { MobileSidebar, Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";

const Loading = () => <div className="grid min-h-dvh place-items-center text-sm text-muted-foreground" role="status">Loading…</div>;

/** Everything behind sign-in. */
export function Layout() {
  const { user, profile, loading, profileError, signOut } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = React.useState(false);

  // Come back to this page after signing in, unless someone just signed out here:
  // the next person to sign in should start at their own home page.
  const wasSignedIn = React.useRef(false);
  React.useEffect(() => { if (user) wasSignedIn.current = true; }, [user]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={wasSignedIn.current ? null : { from: location.pathname }} />;
  if (!profile) {
    return (
      <div className="grid min-h-dvh place-content-center gap-3 p-6 text-center">
        <p>Could not load your profile{profileError ? `: ${profileError.message}` : "."}</p>
        <Button variant="outline" onClick={() => void signOut()}>Sign out</Button>
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-background">
      <Sidebar role={profile.role} />
      <MobileSidebar role={profile.role} isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
      <TopNav profile={profile} />
      <main className="pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 lg:pb-10 lg:pt-6 lg:pl-[16.5rem] lg:pr-6"><InstallApp /><div key={location.pathname} className="mx-auto max-w-6xl animate-slide-up"><Outlet /></div></main>
      <BottomNav role={profile.role} onMore={() => setMenuOpen(true)} />
    </div>
  );
}

/** Sends people to their own home page. Hiding pages is a convenience: the database enforces access. */
export function RequireRole({ roles }: { roles: Role[] }) {
  const { profile } = useAuth();
  if (!profile) return null;
  return roles.includes(profile.role) ? <Outlet /> : <Navigate to={homeFor(profile.role)} replace />;
}

/** Sign-in and registration: skipped when already signed in. */
export function GuestLayout() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (user && profile) return <Navigate to={location.state?.from ?? homeFor(profile.role)} replace />;
  return <Outlet />;
}
