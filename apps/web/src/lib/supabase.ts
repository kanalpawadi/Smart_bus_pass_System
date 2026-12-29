import { createClient, FunctionsHttpError } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || "http://localhost", anonKey || "missing", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
});

/** Returns the data, or throws so that React Query shows the error. */
export function unwrap<T>(result: { data: unknown; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  return unwrap<T>(await supabase.rpc(name, args));
}

/** Calls an edge function, and surfaces the message it sent instead of the bare status code. */
export async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error instanceof FunctionsHttpError) {
    const detail = await error.context.json().catch(() => null);
    throw new Error(detail?.error ?? "The server could not complete the request");
  }
  if (error) throw new Error("Could not reach the server. Check your connection and try again.");
  return data as T;
}
