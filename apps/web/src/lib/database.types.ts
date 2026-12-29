// The rows the app reads, matching supabase/migrations.
export type Role = "student" | "faculty_admin" | "conductor" | "super_admin";
export type ApplicationStatus =
  | "applied" | "reviewed" | "rejected" | "changes_requested" | "approved"
  | "paid" | "pass_ready" | "revoked" | "expired" | "cancelled";
export type PaymentStatus = "pending" | "authorized" | "captured" | "failed" | "refunded";
export type PassStatus = "active" | "revoked" | "expired";

export interface Department { id: string; name: string; code: string }
export interface Stop { id: string; route_id: string; name: string; sequence: number }
export interface Bus { id: string; route_id: string | null; bus_number: string; capacity: number | null; active: boolean }
export interface Fee { id: string; route_id: string; duration_months: number; amount_paise: number; active: boolean }
export interface Route {
  id: string; name: string; code: string; origin: string; destination: string; total_seats: number; active: boolean;
}
export interface Profile {
  id: string; role: Role; first_name: string | null; last_name: string | null; email: string | null; phone: string | null;
  photo_url: string | null; department_id: string | null; student_id: string | null;
}
export interface Application {
  id: string; student_id: string; route_id: string; stop_id: string; duration_months: number; fee_paise: number;
  status: ApplicationStatus; admin_notes: string | null; created_at: string;
}
export interface Payment {
  id: string; application_id: string; razorpay_order_id: string | null; razorpay_payment_id: string | null;
  amount_paise: number; status: PaymentStatus; created_at: string;
}
export interface Pass {
  id: string; student_id: string; token: string; start_date: string; end_date: string; status: PassStatus; created_at: string;
}
export interface Notification { id: string; title: string; message: string; read: boolean; sent_at: string }
export interface AuditLog {
  id: string; action: string; table_name: string; record_id: string | null;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string;
}
export interface VerifyResult {
  status: "valid" | "expired" | "not_yet_active" | "revoked" | "not_found";
  message?: string; start_date?: string; end_date?: string; route?: string; stop?: string;
  student?: { name: string; student_id: string | null; department: string | null; photo_url: string | null };
}
