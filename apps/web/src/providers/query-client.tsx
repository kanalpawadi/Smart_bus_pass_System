import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type * as React from "react";
import { toast } from "sonner";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  // Every failed action says why, without each page having to remember to.
  mutationCache: new MutationCache({ onError: (error) => { toast.error(error.message); } }),
});

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
