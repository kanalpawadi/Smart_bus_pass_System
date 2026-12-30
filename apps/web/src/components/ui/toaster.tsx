import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "@/providers/theme-provider";

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return <SonnerToaster position="top-center" theme={resolvedTheme} richColors closeButton mobileOffset={{ top: "calc(env(safe-area-inset-top) + 12px)" }} />;
}
