import type { PGlite } from "@electric-sql/pglite";
import type { Auth } from "./auth.ts";

/** Accounts for the local demo only. They are never created in a real Supabase project. */
export const DEMO_PASSWORD = "buspass-demo";
export const DEMO_USERS = [
  { email: "student@demo.test", first_name: "Asha", last_name: "Rao", role: "student", department: "CSE", student_id: "CSE-2024-017" },
  { email: "student2@demo.test", first_name: "Imran", last_name: "Shaikh", role: "student", department: "ECE", student_id: "ECE-2024-042" },
  { email: "faculty@demo.test", first_name: "Meera", last_name: "Iyer", role: "faculty_admin", department: "CSE" },
  { email: "conductor@demo.test", first_name: "Suresh", last_name: "Patil", role: "conductor" },
  { email: "admin@demo.test", first_name: "Nisha", last_name: "Kulkarni", role: "super_admin" },
] as const;

export async function createDemoUsers(db: PGlite, auth: Auth): Promise<void> {
  for (const { email, role, ...user } of DEMO_USERS) {
    const { id } = await auth.createUser(email, DEMO_PASSWORD, user);
    await db.query(
      `update public.profiles set role = $2, department_id = (select id from public.departments where code = $3) where id = $1`,
      [id, role, "department" in user ? user.department : null]);
  }
}
