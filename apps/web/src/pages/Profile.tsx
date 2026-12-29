import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { PhotoFitter } from "@/components/PhotoFitter";
import { Field, PageHeader } from "@/components/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import type { Profile as ProfileRow } from "@/lib/database.types";
import { openPicture } from "@/lib/photo-fit";
import { useDepartments } from "@/lib/queries";
import { supabase, unwrap } from "@/lib/supabase";
import { profileSchema } from "@/lib/validations";
import { NewPasswordForm } from "@/pages/ResetPassword";

export default function Profile() {
  const { profile } = useAuth();
  return profile && <ProfileView profile={profile} />;
}

function ProfileView({ profile }: { profile: ProfileRow }) {
  const queryClient = useQueryClient();
  const departments = useDepartments();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const isStudent = profile.role === "student";
  const { register, handleSubmit, formState: { errors, isDirty } } = useForm({
    resolver: zodResolver(profileSchema),
    values: {
      first_name: profile.first_name ?? "", last_name: profile.last_name ?? "", phone: profile.phone ?? "",
      department_id: profile.department_id ?? "", student_id: profile.student_id ?? "",
    },
  });
  const save = useMutation({
    mutationFn: async (changes: Partial<ProfileRow>) => unwrap(await supabase.from("profiles").update(changes).eq("id", profile.id)),
    onSuccess: () => { toast.success("Profile saved"); return queryClient.invalidateQueries({ queryKey: ["profile"] }); },
  });
  const [picture, setPicture] = React.useState<ImageBitmap | null>(null);
  const open = useMutation({ mutationFn: openPicture, onSuccess: setPicture });
  const adjust = async () => open.mutate(await (await fetch(profile.photo_url!)).blob());
  return (
    <>
      <PageHeader title="Profile" description={profile.email ?? undefined} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Your details</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-20 w-20 bg-muted"><AvatarImage src={profile.photo_url ?? undefined} alt="Your photo" /><AvatarFallback>No photo</AvatarFallback></Avatar>
              <div className="space-y-2">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Photo file" onChange={(e) => { const f = e.target.files?.[0]; if (f) open.mutate(f); e.target.value = ""; }} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={open.isPending} onClick={() => fileRef.current?.click()}>{profile.photo_url ? "Change photo" : "Add photo"}</Button>
                  {profile.photo_url && <Button variant="outline" size="sm" disabled={open.isPending} onClick={adjust}>Adjust</Button>}
                </div>
                {picture && <PhotoFitter picture={picture} saving={save.isPending} onCancel={() => setPicture(null)} onSave={(photo_url) => save.mutate({ photo_url }, { onSuccess: () => setPicture(null) })} />}
                {isStudent && <p className="text-xs text-muted-foreground">A clear photo of your face. Conductors check it, so it is fixed while you hold a pass.</p>}
              </div>
            </div>
            <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => save.mutate({
              first_name: v.first_name, last_name: v.last_name, phone: v.phone || null,
              ...(isStudent && !profile.department_id && v.department_id ? { department_id: v.department_id } : {}),
              ...(isStudent && !profile.student_id && v.student_id ? { student_id: v.student_id } : {}),
            }))}>
              <div className="grid grid-cols-2 gap-4">
                <Field label="First name" error={errors.first_name?.message}><Input {...register("first_name")} /></Field>
                <Field label="Last name" error={errors.last_name?.message}><Input {...register("last_name")} /></Field>
              </div>
              <Field label="Mobile" error={errors.phone?.message}><Input type="tel" {...register("phone")} /></Field>
              {(isStudent || profile.role === "faculty_admin") && (
                <Field label="Department" hint={!isStudent || profile.department_id ? "Ask an administrator to change this" : undefined}>
                  <Select {...register("department_id")} disabled={!isStudent || !!profile.department_id}>
                    <option value="">Not set</option>
                    {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </Select>
                </Field>
              )}
              {isStudent && (
                <Field label="Roll number" error={errors.student_id?.message} hint={profile.student_id ? "Ask an administrator to change this" : undefined}>
                  <Input {...register("student_id")} readOnly={!!profile.student_id} />
                </Field>
              )}
              <Button type="submit" disabled={!isDirty || save.isPending}>Save</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Password</CardTitle></CardHeader>
          <CardContent><NewPasswordForm onDone={() => {}} /></CardContent>
        </Card>
      </div>
    </>
  );
}
