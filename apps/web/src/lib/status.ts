import type { ApplicationStatus, PassStatus, PaymentStatus, VerifyResult } from "@/lib/database.types";

export type Tone = "success" | "warning" | "info" | "danger" | "neutral";
export type StatusInfo = { label: string; tone: Tone };

export const applicationStatus: Record<ApplicationStatus, StatusInfo> = {
  applied: { label: "Submitted", tone: "warning" },
  reviewed: { label: "Under review", tone: "info" },
  changes_requested: { label: "Changes requested", tone: "warning" },
  approved: { label: "Awaiting payment", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  pass_ready: { label: "Pass issued", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  revoked: { label: "Revoked", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
  cancelled: { label: "Withdrawn", tone: "neutral" },
};
export const paymentStatus: Record<PaymentStatus, StatusInfo> = {
  pending: { label: "Not completed", tone: "warning" },
  authorized: { label: "Authorized", tone: "info" },
  captured: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
};
export const passStatus: Record<PassStatus, StatusInfo> = {
  active: { label: "Active", tone: "success" },
  expired: { label: "Expired", tone: "neutral" },
  revoked: { label: "Revoked", tone: "danger" },
};
export const verifyStatus: Record<VerifyResult["status"], StatusInfo> = {
  valid: { label: "Valid pass", tone: "success" },
  not_yet_active: { label: "Not active yet", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  revoked: { label: "Revoked", tone: "danger" },
  not_found: { label: "Pass not found", tone: "danger" },
};
