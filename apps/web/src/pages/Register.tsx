import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthCard, linkClass } from "@/components/AuthCard";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDepartments } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { registerSchema } from "@/lib/validations";

export default function Register() {
  const navigate = useNavigate();
  const departments = useDepartments();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { first_name: "", last_name: "", email: "", phone: "", department_id: "", student_id: "", password: "" },
  });
  const onSubmit = handleSubmit(async ({ email, password, ...data }) => {
    const { data: result, error } = await supabase.auth.signUp({ email, password, options: { data } });
    if (error) { toast.error(error.message); return; }
    if (result.session) return; // Signed in straight away; GuestLayout moves on.
    toast.success("Check your email to confirm your account, then sign in.");
    navigate("/login");
  });
  return (
    <AuthCard title="Create your account" description="For students. Staff accounts are set up by an administrator." footer={<>Already registered? <Link to="/login" className={linkClass}>Sign in</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name" error={errors.first_name?.message}><Input autoComplete="given-name" {...register("first_name")} /></Field>
          <Field label="Last name" error={errors.last_name?.message}><Input autoComplete="family-name" {...register("last_name")} /></Field>
        </div>
        <Field label="Department" error={errors.department_id?.message ?? (departments.isError ? "Could not load departments. Refresh the page." : undefined)}>
          <Select {...register("department_id")}>
            <option value="">Choose…</option>
            {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        <Field label="Roll number" error={errors.student_id?.message}><Input {...register("student_id")} /></Field>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Mobile (optional)" error={errors.phone?.message}><Input type="tel" autoComplete="tel-national" {...register("phone")} /></Field>
        <Field label="Password" error={errors.password?.message} hint="At least 8 characters"><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create account"}</Button>
      </form>
    </AuthCard>
  );
}
