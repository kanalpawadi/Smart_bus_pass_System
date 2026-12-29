import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageHeader, QueryView } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDepartments } from "@/lib/queries";
import { supabase, unwrap } from "@/lib/supabase";
import { useTheme } from "@/providers/theme-provider";

export default function AdminSettings() {
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const departments = useDepartments();
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const done = () => { toast.success("Saved"); return queryClient.invalidateQueries({ queryKey: ["departments"] }); };
  const add = useMutation({
    mutationFn: async () => {
      const result = await supabase.from("departments").insert({ name: name.trim(), code: code.trim().toUpperCase() });
      if (result.error?.code === "23505") throw new Error("That code is already in use");
      unwrap(result);
    },
    onSuccess: () => { setName(""); setCode(""); return done(); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const result = await supabase.from("departments").delete().eq("id", id);
      if (result.error?.code === "23503") throw new Error("People belong to this department, so it cannot be deleted");
      unwrap(result);
    },
    onSuccess: done,
  });
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Departments</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <QueryView query={departments}>{(rows) => (
              <ul className="divide-y rounded-md border text-sm">{rows.map((d) => <li key={d.id} className="flex items-center justify-between py-1.5 pl-3 pr-1"><span>{d.name} <span className="text-muted-foreground">({d.code})</span></span><Button size="sm" variant="ghost" aria-label={`Delete ${d.name}`} disabled={remove.isPending} onClick={() => remove.mutate(d.id)}><Trash2 className="h-4 w-4" /></Button></li>)}</ul>
            )}</QueryView>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
              <Input aria-label="Department name" placeholder="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
              <Input aria-label="Department code" placeholder="Code" maxLength={10} className="w-24" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button type="submit" variant="outline" disabled={!name.trim() || !code.trim() || add.isPending}>Add</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
          <CardContent><Select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)}><option value="system">Same as this device</option><option value="light">Light</option><option value="dark">Dark</option></Select></CardContent>
        </Card>
      </div>
    </>
  );
}
