import { BusFront, Check, CreditCard, Landmark, Loader2, ShieldCheck, Smartphone, X } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn, formatMoney } from "@/lib/utils";

const methods = [
  { key: "upi", label: "UPI", icon: Smartphone, choices: ["Google Pay", "PhonePe", "Paytm", "BHIM"], wait: "Waiting for you to approve in the UPI app…" },
  { key: "card", label: "Card", icon: CreditCard, choices: ["Demo Visa ending 1111", "Demo RuPay ending 0008"], wait: "Checking with the card's bank…" },
  { key: "bank", label: "Netbanking", icon: Landmark, choices: ["State Bank of India", "HDFC Bank", "ICICI Bank", "Bank of Maharashtra"], wait: "Contacting your bank…" },
] as const;
type Step = "choose" | "working" | "done" | "failed";
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Looks and behaves like a payment window, but takes no details and moves no money. */
export function DemoCheckout({ amount, description, onPay, onDone, onCancel }: {
  amount: number; description: string; onPay: () => Promise<unknown>; onDone: () => void; onCancel: () => void;
}) {
  const [method, setMethod] = React.useState<(typeof methods)[number]>(methods[0]);
  const [choice, setChoice] = React.useState<string>(methods[0].choices[0]);
  const [step, setStep] = React.useState<Step>("choose");
  const [problem, setProblem] = React.useState("");
  const busy = step === "working" || step === "done";

  const run = async (succeed: boolean) => {
    setStep("working");
    await pause(1600);
    if (!succeed) { setProblem("The bank declined this demo payment. Nothing was charged."); setStep("failed"); return; }
    try {
      await onPay();
      setStep("done");
      await pause(1500);
      onDone();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong");
      setStep("failed");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <DialogContent className="max-w-md gap-0 overflow-x-hidden p-0 max-sm:pb-[env(safe-area-inset-bottom)] [&>button]:text-white">
        <div className="flex items-center gap-3 bg-[#106549] px-5 py-4 text-white">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-white/15"><BusFront className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base text-white">College Bus Pass</DialogTitle>
            <DialogDescription className="truncate text-white/85">{description}</DialogDescription>
          </div>
        </div>
        <p className="border-b-4 border-highlight bg-highlight/20 px-5 py-2 text-center text-xs font-medium">Demo payment. No real money is charged.</p>

        <div className="min-h-[21rem] p-5" aria-live="polite">
          {step === "choose" && (
            <div className="animate-slide-up space-y-4">
              <p className="flex items-baseline justify-between"><span className="text-sm text-muted-foreground">Amount to pay</span><span className="text-2xl font-semibold tabular-nums">{formatMoney(amount)}</span></p>
              <div role="group" aria-label="Payment method" className="grid grid-cols-3 gap-2">
                {methods.map((m) => (
                  <button key={m.key} type="button" aria-pressed={m.key === method.key} onClick={() => { setMethod(m); setChoice(m.choices[0]); }}
                    className={cn("flex flex-col items-center gap-1.5 rounded-lg border p-3 text-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", m.key === method.key ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:border-primary/40")}>
                    <m.icon className="h-5 w-5" />{m.label}
                  </button>
                ))}
              </div>
              <fieldset key={method.key} className="animate-slide-up divide-y rounded-lg border bg-card">
                <legend className="sr-only">{method.label} options</legend>
                {method.choices.map((c) => (
                  <label key={c} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-accent">
                    <input type="radio" name="choice" className="h-4 w-4 accent-primary" checked={choice === c} onChange={() => setChoice(c)} />{c}
                  </label>
                ))}
              </fieldset>
              <Button className="w-full" onClick={() => run(true)}>Pay {formatMoney(amount)}</Button>
              <button type="button" onClick={() => run(false)} className="mx-auto block rounded text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Simulate a failed payment</button>
            </div>
          )}
          {step === "working" && (
            <Message icon={<Loader2 className="h-9 w-9 animate-spin text-primary" />} title="Processing payment" note={method.wait} />
          )}
          {step === "done" && (
            <Message icon={<span className="grid h-16 w-16 animate-pop place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-9 w-9" strokeWidth={3} /></span>} title="Payment successful" note={`${formatMoney(amount)} with ${choice}. Opening your pass…`} />
          )}
          {step === "failed" && (
            <Message icon={<span className="grid h-16 w-16 animate-pop place-items-center rounded-full bg-destructive text-destructive-foreground"><X className="h-9 w-9" strokeWidth={3} /></span>} title="Payment failed" note={problem}>
              <Button onClick={() => setStep("choose")}>Try again</Button>
            </Message>
          )}
        </div>
        <p className="flex items-center justify-center gap-1.5 border-t py-3 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Never enter real card or UPI details in a demo</p>
      </DialogContent>
    </Dialog>
  );
}

function Message({ icon, title, note, children }: { icon: React.ReactNode; title: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[18rem] flex-col items-center justify-center gap-3 text-center">
      {icon}<p className="text-lg font-semibold">{title}</p><p className="text-sm text-muted-foreground">{note}</p>{children}
    </div>
  );
}
