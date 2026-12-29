import { z } from "zod";

const email = z.email("Enter a valid email address");
const password = z.string().min(8, "Use at least 8 characters");
const name = z.string().trim().min(1, "Required").max(50, "Use 50 characters or fewer");
const phone = z.string().trim().refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "Enter a 10-digit mobile number");

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password") });
export const forgotSchema = z.object({ email });
export const registerSchema = z.object({
  first_name: name, last_name: name, email, phone,
  department_id: z.string().min(1, "Choose your department"), student_id: name, password,
});
export const profileSchema = z.object({
  first_name: name, last_name: name, phone, department_id: z.string(),
  student_id: z.string().trim().max(50, "Use 50 characters or fewer"),
});
export const newPasswordSchema = z.object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match" });
export const routeSchema = z.object({
  name, code: z.string().trim().min(1, "Required").max(10, "Use 10 characters or fewer").transform((v) => v.toUpperCase()),
  origin: name, destination: name,
  total_seats: z.coerce.number<string>().int("Use a whole number").min(1, "At least 1 seat"),
});
export const feeSchema = z.object({
  route_id: z.string().min(1, "Choose a route"),
  duration_months: z.coerce.number<string>().int("Use a whole number").min(1, "At least 1 month").max(24, "At most 24 months"),
  amount: z.coerce.number<string>().positive("Enter an amount").max(100000, "At most ₹1,00,000"),
});
