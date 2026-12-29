import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import * as React from "react";
import { QrScanner } from "@/components/QrScanner";
import { Field, PageHeader } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { VerifyResult } from "@/lib/database.types";
import { verifyStatus } from "@/lib/status";
import { rpc } from "@/lib/supabase";
import { cn, formatDateIN } from "@/lib/utils";

export default function ConductorScan() {
  const [code, setCode] = React.useState("");
  const verify = useMutation({ mutationFn: (value: string) => rpc<VerifyResult>("verify_pass", { p_code: value }) });
  const next = () => { setCode(""); verify.reset(); };
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Scan a pass" />
      <Card><CardContent className="space-y-5 pt-6">
        {verify.data ? <Result result={verify.data} onNext={next} /> : (
          <>
            {verify.isPending ? <p role="status" className="py-16 text-center text-sm">Checking…</p> : <QrScanner key={verify.failureCount} onCode={(c) => verify.mutate(c)} />}
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) verify.mutate(code); }}>
              <div className="flex-1"><Field label="Or type the pass code"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-1234" autoComplete="off" className="font-mono uppercase placeholder:normal-case" /></Field></div>
              <Button type="submit" disabled={!code.trim() || verify.isPending}>Check</Button>
            </form>
          </>
        )}
      </CardContent></Card>
    </div>
  );
}

function Result({ result, onNext }: { result: VerifyResult; onNext: () => void }) {
  const valid = result.status === "valid";
  const Icon = valid ? CheckCircle2 : XCircle;
  const { student } = result;
  return (
    <div className="space-y-5 text-center">
      <div role="status" className={cn("animate-pop rounded-lg py-5 text-white", valid ? "bg-emerald-700" : "bg-rose-700")}>
        <Icon className="mx-auto mb-1 h-12 w-12" /><p className="text-2xl font-bold">{verifyStatus[result.status].label}</p>
      </div>
      {result.message && <p className="text-sm text-muted-foreground">{result.message}</p>}
      {student && (
        <>
          {student.photo_url ? <img src={student.photo_url} alt="Student" className="mx-auto h-40 w-40 rounded-lg object-cover" /> : <p className="text-sm text-muted-foreground">No photo on file. Ask for the college ID card.</p>}
          <div><p className="text-lg font-semibold">{student.name}</p><p className="text-sm text-muted-foreground">{[student.student_id, student.department].filter(Boolean).join(" · ")}</p></div>
          <p className="text-sm">{result.route} · {result.stop}<br />{formatDateIN(result.start_date!)} to {formatDateIN(result.end_date!)}</p>
        </>
      )}
      <Button size="lg" className="w-full" onClick={onNext} autoFocus>Check next pass</Button>
    </div>
  );
}
