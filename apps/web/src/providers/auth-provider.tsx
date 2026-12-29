import type { User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import type { Profile } from "@/lib/database.types";
import { supabase, unwrap } from "@/lib/supabase";

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileError: Error | null;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = React.useState<User | null | undefined>(undefined);

  React.useEffect(() => {
    // Only state is set here: calling Supabase inside this callback can deadlock it.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser((current) => (current && current.id === session?.user.id ? current : session?.user ?? null));
      if (event === "SIGNED_OUT") queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const profile = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => unwrap<Profile>(await supabase.from("profiles").select("*").eq("id", user!.id).single()),
    enabled: !!user,
  });

  return (
    <AuthContext.Provider value={{
      user: user ?? null,
      profile: (user && profile.data) || null,
      loading: user === undefined || (!!user && profile.isPending),
      profileError: profile.error,
      signOut: async () => { await supabase.auth.signOut({ scope: "local" }); },
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
