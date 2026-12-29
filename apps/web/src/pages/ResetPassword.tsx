import { zodResolver } from "@hookform/resolvers/zod";
import * as React from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthCard, linkClass } from "@/components/AuthCard";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { forgotSchema, newPasswordSchema } from "@/lib/validations";

const back = <Link to="/login" className={linkClass}>Back to sign in</Link>;

export function ForgotPassword() {
  const [sent, setSent] = React.useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const onSubmit = handleSubmit(async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    if (error) toast.error(error.message);
    else setSent(true);
  });
  if (sent) return <AuthCard title="Check your email" description="If that address has an account, a reset link is on its way. Open it in this browser." footer={back}>{null}</AuthCard>;
  return (
    <AuthCard title="Reset your password" description="We will email you a link to choose a new one." footer={back}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>Send reset link</Button>
      </form>
    </AuthCard>
  );
}

export function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(newPasswordSchema), defaultValues: { password: "", confirm: "" },
  });
  const onSubmit = handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { toast.error(error.message); return; }
    toast.success("Password changed");
    reset();
    onDone();
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="New password" error={errors.password?.message} hint="At least 8 characters"><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
      <Field label="Repeat new password" error={errors.confirm?.message}><Input type="password" autoComplete="new-password" {...register("confirm")} /></Field>
      <Button type="submit" disabled={isSubmitting}>Change password</Button>
    </form>
  );
}

export function ResetPassword() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  if (loading) return <p role="status" className="p-8 text-center text-sm text-muted-foreground">Loading…</p>;
  if (!user) return <AuthCard title="This link no longer works" description="Reset links can be used once, in the browser that asked for them." footer={<Link to="/forgot-password" className={linkClass}>Send a new link</Link>}>{null}</AuthCard>;
  return <AuthCard title="Choose a new password" description={user.email ?? ""}><NewPasswordForm onDone={() => navigate("/")} /></AuthCard>;
}
