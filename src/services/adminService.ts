import axios from "axios";
import { apiOrigin } from "./apiOrigin";
import type { FeedbackEntry } from "./supportService";

export type AdminAccess = "admin" | "super_admin";
export type AccountRole = "user" | AdminAccess;
export type PlanId = "free" | "pro" | "enterprise";
export type AccountStatus = "active" | "suspended";
export type SubscriptionStatus = "active" | "past_due" | "canceling" | "expired";

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  plan: PlanId;
  role: AccountRole;
  status: AccountStatus;
  membership: "owner" | "member" | null;
  billingStatus: SubscriptionStatus | "free" | "included";
  paidThrough: string | null;
  accountChangesAvailable?: boolean;
}
export interface AdminSubscription {
  id: string;
  owner: { name: string; email: string } | null;
  plan: Exclude<PlanId, "free">;
  status: SubscriptionStatus;
  amount: number;
  paidThrough: string;
  seats: number;
}
export interface AdminOverview {
  accounts: number;
  signups: number;
  suspended: number;
  pending: number;
  subscriptions: { plan: AdminSubscription["plan"]; status: SubscriptionStatus; count: number }[];
}
export type RevenueDays = 7 | 30 | 90;
export interface AdminRevenueReport {
  currency: "NGN";
  days: RevenueDays;
  start: string;
  end: string;
  bucketDays: number;
  current: { grossMinor: number; payments: number; missingAmounts: number };
  previous: AdminRevenueReport["current"];
  plans: { plan: Exclude<PlanId, "free">; grossMinor: number; payments: number }[];
  trend: { start: string; end: string; grossMinor: number }[];
}
export interface PendingSignup {
  id: string;
  name: string;
  email: string;
  country?: string;
  ownerSetup: boolean;
  createdAt: string;
  lastSignupAt: string;
  expiresAt: string;
  lastCodeAt: string | null;
  remindersSent: number;
  lastReminderAt?: string;
  nextReminderAt: string | null;
  reminderStatus?: "sent" | "failed";
  remindersStoppedAt?: string;
  lastAdminEmailAt?: string;
  lastAdminEmailBy?: string;
  lastAdminEmailStatus?: "sending" | "sent" | "failed";
  suspended: boolean;
}
export interface AuditEntry {
  id: string;
  actorName: string;
  targetName: string;
  action: "role" | "status";
  before: string;
  after: string;
  reason?: string;
  createdAt: string;
  email: { state: "queued" | "sending" | "sent" | "failed" | "skipped"; attempts: number; sentAt?: string } | null;
}
interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const service = axios.create({ baseURL: apiOrigin + "/ducconverter/admin", timeout: 15_000 });
service.interceptors.request.use((request) => {
  const token = localStorage.getItem("token");
  if (token) request.headers.Authorization = "Bearer " + token;
  return request;
});

export class AdminRequestError extends Error {
  constructor(readonly status: number | undefined, message: string) { super(message); }
}

async function request<T>(response: Promise<{ data: T }>): Promise<T> {
  try {
    return (await response).data;
  } catch (error) {
    if (!axios.isAxiosError(error) || axios.isCancel(error)) throw error;
    const data = error.response?.data;
    throw new AdminRequestError(error.response?.status, data?.error ?? data?.message ?? "Admin is temporarily unavailable. Try again.");
  }
}

export const adminService = {
  overview: (signal: AbortSignal) => request(service.get<AdminOverview>("/overview", { signal })),
  revenue: (days: RevenueDays, signal: AbortSignal) =>
    request(service.get<AdminRevenueReport>("/revenue", { params: { days }, signal })),
  users: (params: URLSearchParams, signal: AbortSignal) =>
    request(service.get<Page<AdminAccount> & { accountChangesAvailable?: boolean }>("/users", { params, signal })),
  pendingUsers: (params: URLSearchParams, signal: AbortSignal) => request(service.get<Page<PendingSignup>>("/pending-users", { params, signal })),
  emailPendingUser: (id: string, subject: string, message: string) =>
    request(service.post<void>("/pending-users/" + encodeURIComponent(id) + "/email", { subject, message }, { timeout: 75_000 })),
  account: (id: string, signal: AbortSignal) => request(service.get<AdminAccount>("/users/" + encodeURIComponent(id), { signal })),
  subscriptions: (params: URLSearchParams, signal: AbortSignal) => request(service.get<Page<AdminSubscription>>("/subscriptions", { params, signal })),
  audit: (params: URLSearchParams, signal: AbortSignal) => request(service.get<Page<AuditEntry>>("/audit", { params, signal })),
  feedback: (params: URLSearchParams, signal: AbortSignal) =>
    request(service.get<Page<FeedbackEntry>>("/feedback", { params, signal })),
  changeRole: (id: string, role: "user" | "admin") => request(service.patch<{ changed: boolean }>("/users/" + encodeURIComponent(id) + "/role", { role })),
  changeStatus: (id: string, status: AccountStatus, reason: string) => request(service.patch<{ changed: boolean }>("/users/" + encodeURIComponent(id) + "/status", { status, reason })),
};
