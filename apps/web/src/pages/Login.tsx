import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AuthCard, linkClass } from "@/components/AuthCard";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { loginSchema } from "@/lib/validations";

export default function Login() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" },
  });
  // Signing in updates the session, and GuestLayout then leaves this page.
  const onSubmit = handleSubmit(async (values) => {
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) toast.error(error.message);
  });
  return (
    <AuthCard title="Sign in" description="Use your college bus pass account" footer={<>New here? <Link to="/register" className={linkClass}>Create an account</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...register("password")} /></Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : "Sign in"}</Button>
        <p className="text-center text-sm"><Link to="/forgot-password" className={linkClass}>Forgot your password?</Link></p>
      </form>
    </AuthCard>
  );
}
