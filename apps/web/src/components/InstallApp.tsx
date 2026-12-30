import { Download, Share, X } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";

interface InstallPrompt extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: string }> }

// Android offers this once, often before the page is ready, so it is kept from the start.
let offered: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const offer = (value: InstallPrompt | null) => { offered = value; listeners.forEach((l) => l()); };
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer(e as InstallPrompt); });
window.addEventListener("appinstalled", () => offer(null));

const DISMISSED = "install-dismissed";
const installed = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
// An iPad says it is a Mac, but no Mac has a touch screen.
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Offers to put the app on the phone's home screen. */
export function InstallApp() {
  const prompt = React.useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => offered);
  const [hidden, setHidden] = React.useState(() => { try { return localStorage.getItem(DISMISSED) === "1"; } catch { return false; } });
  if (hidden || installed() || !(prompt || isApple())) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(DISMISSED, "1"); } catch { /* private browsing */ } };
  const install = async () => { await prompt!.prompt(); if ((await prompt!.userChoice).outcome === "accepted") setHidden(true); offer(null); };
  return (
    <div className="mb-5 flex animate-slide-up items-center gap-3 rounded-2xl border bg-card p-3 text-sm shadow-sm lg:hidden">
      <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Get the app</p>
        <p className="text-xs text-muted-foreground">{prompt ? "Add Bus Pass to your home screen" : <>Tap <Share className="inline h-3.5 w-3.5 align-text-bottom" aria-label="Share" /> then “Add to Home Screen”</>}</p>
      </div>
      {prompt && <Button size="sm" onClick={install}><Download className="h-4 w-4" /> Install</Button>}
      <button onClick={dismiss} aria-label="Not now" className="rounded-full p-2 text-muted-foreground hover:bg-accent"><X className="h-4 w-4" /></button>
    </div>
  );
}
