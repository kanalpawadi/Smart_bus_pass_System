import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(paise: number | null | undefined): string {
  return `₹${((paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const IST = "Asia/Kolkata";

/** Accepts a timestamp, or a plain YYYY-MM-DD date, which stays on that day in any time zone. */
export function formatDateIN(date: string): string {
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(date);
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: plain ? "UTC" : IST });
}

export function formatDateTimeIN(date: string): string {
  return new Date(date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: IST });
}

/** Today in India as YYYY-MM-DD, which compares directly with pass dates. */
export function todayIN(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: IST });
}

export function daysUntil(date: string, today = todayIN()): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
}

export function fullName(p: { first_name: string | null; last_name: string | null } | null | undefined): string {
  return [p?.first_name, p?.last_name].filter(Boolean).join(" ") || "Unnamed";
}

export const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;

/** The part of the pass code a person can read out: ABCD-1234. */
export const shortCode = (token: string) => `${token.slice(0, 4)}-${token.slice(4, 8)}`.toUpperCase();
