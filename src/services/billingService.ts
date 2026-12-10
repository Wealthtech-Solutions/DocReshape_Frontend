import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { apiOrigin } from "./apiOrigin";

export interface Plan {
  id: "free" | PaidPlan;
  name: string;
  priceMinor: number;
  conversions: number;
  uploadMb: number;
  editableWord: boolean;
  teamMembers: number;
  documentLocks: number | null;
}

export type PaidPlan = "pro" | "enterprise";

export interface TeamMember {
  _id: string;
  name: string;
  email: string;
}
export type TeamUsageMember = TeamMember & { used: number; remaining: number; allowance: number };

export interface BillingAccount {
  plan: Plan;
  currency: "NGN";
  status: "free" | "active" | "past_due" | "canceling" | "expired" | "included";
  lifetime: boolean;
  renewsAt: string | null;
  paidThrough: string | null;
  periodEnd: string;
  checkoutAvailable: boolean;
  canManageBilling: boolean;
  teamRole: "owner" | "member" | null;
  used: number;
  remaining: number;
  allowance?: number;
  lockRemaining: number | null;
}

const service = axios.create({ baseURL: apiOrigin + "/ducconverter/billing" });
service.interceptors.request.use((request) => {
  const token = localStorage.getItem("token");
  if (token) request.headers.Authorization = "Bearer " + token;
  return request;
});

async function request<T>(promise: Promise<{ data: T }>) {
  try {
    return (await promise).data;
  } catch (error) {
    throw new Error(axios.isAxiosError(error) && typeof error.response?.data?.error === "string"
      ? error.response.data.error
      : "Billing is temporarily unavailable. Please try again.");
  }
}

export const billingAccountKey = (userId: string) => ["billing-account", userId] as const;

const account = (signal?: AbortSignal) => request(service.get<BillingAccount>("/account", { signal }));

export function useBillingAccount(userId?: string) {
  return useQuery({
    queryKey: billingAccountKey(userId ?? ""),
    queryFn: ({ signal }) => account(signal),
    enabled: Boolean(userId),
    staleTime: 30_000,
    retry: false,
  });
}

export const billingService = {
  account,
  completeConversion: (requestId: string) => request(service.post<void>("/conversion", { requestId })),
  plans: () => request(service.get<{ plans: (Plan & { checkoutAvailable: boolean })[]; currency: "NGN" }>("/plans")),
  checkout: (planId: PaidPlan) => request(service.post<{ url: string }>("/checkout", { planId })),
  confirm: (reference: string) => request(service.post<{ status: "confirmed" | "pending" | "failed" }>("/confirm", { reference })),
  manage: () => request(service.post<{ url: string }>("/manage")),
  completeLock: (requestId: string, signal: AbortSignal) => request(service.post<{ accepted: boolean; remaining: number | null }>("/document-lock", { requestId }, {
    signal, timeout: 12_000, validateStatus: (status) => status === 200 || status === 429,
  })),
  team: (signal: AbortSignal) => request(service.get<{ members: TeamUsageMember[]; limit: number; ownerRemaining: number; periodEnd: string }>("/team", { signal })),
  addMember: (email: string) => request(service.post<{ member: TeamMember }>("/team", { email })),
  removeMember: (id: string) => request(service.delete("/team/" + encodeURIComponent(id))),
  setMemberAllowance: (id: string, allowance: number) =>
    request(service.patch<void>("/team/" + encodeURIComponent(id) + "/allowance", { allowance })),
};

export const formatNaira = (amountMinor: number) => new Intl.NumberFormat("en-NG", {
  style: "currency", currency: "NGN", maximumFractionDigits: 0,
}).format(amountMinor / 100);

export const formatBillingDate = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(date));
