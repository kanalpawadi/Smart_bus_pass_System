import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { Application, Department, Pass, Payment, Route, Stop } from "@/lib/database.types";
import { supabase, unwrap } from "@/lib/supabase";

export type MyApplication = Application & { routes: Route; stops: Stop; payments: Payment[] };
export type MyPass = Pass & { routes: Route; stops: Stop };

/** The student's applications, newest first. */
export function useMyApplications() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-applications", user?.id],
    queryFn: async () => unwrap<MyApplication[]>(await supabase.from("applications")
      .select("*, routes(*), stops(*), payments(*)").eq("student_id", user!.id).order("created_at", { ascending: false })),
    enabled: !!user,
  });
}

export function useMyPasses() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-passes", user?.id],
    queryFn: async () => unwrap<MyPass[]>(await supabase.from("passes")
      .select("*, routes(*), stops(*)").eq("student_id", user!.id).order("created_at", { ascending: false })),
    enabled: !!user,
  });
}

export function useDepartments() {
  return useQuery({
    queryKey: ["departments"],
    queryFn: async () => unwrap<Department[]>(await supabase.from("departments").select("*").order("name")),
  });
}

export const PAGE_SIZE = 25;
interface Pageable {
  range: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null; count: number | null }>;
}

/** One page of a table, with the total so the pager knows where the end is. */
export function usePage<T>(key: unknown[], page: number, build: () => Pageable) {
  return useQuery({
    queryKey: [...key, page],
    queryFn: async () => {
      const result = await build().range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      return { rows: unwrap<T[]>(result), total: result.count ?? 0 };
    },
    placeholderData: keepPreviousData,
  });
}

/** Removes the characters that have a meaning in a PostgREST filter or a LIKE pattern. */
export const searchTerm = (input: string) => input.replace(/[%*,()"\\_:]/g, " ").trim();
