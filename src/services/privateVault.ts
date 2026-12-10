import axios, { AxiosHeaders } from "axios";
import { apiOrigin } from "./apiOrigin";

export type Sealed = { iv: string; data: string };
export type PasswordEnvelope = Sealed & { salt: string };
export type VaultEnvelope = { version: 1; password: PasswordEnvelope; recovery: Sealed };
export type VaultVerification = { challengeId: string; maskedEmail: string; revision: number };
export const eraseHistoryConfirmation = "DELETE HISTORY";
export type VaultEntry = { id: string; details: Sealed; bytes: number };
export type VaultState = {
  vault: (VaultEnvelope & { revision: number; entries: VaultEntry[]; bytes: number }) | null;
  limits: { fileBytes: number; totalBytes: number; files: number };
};

const service = axios.create({ baseURL: apiOrigin + "/ducconverter/vault", timeout: 20_000 });

async function request<T>(config: Parameters<typeof service.request>[0]) {
  try {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Sign in again to use private history.");
    const headers = AxiosHeaders.from(config.headers).set("Authorization", `Bearer ${token}`);
    const res = await service.request<T>({ ...config, headers });
    if (localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in again to use private history.");
    return res.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error ?? error.response?.data?.message;
      throw new Error(typeof message === "string" ? message : "Private history couldn’t be synced. Try again.");
    }
    throw error;
  }
}

export const privateVault = {
  state: (signal?: AbortSignal) => request<VaultState>({ url: "/", signal }),
  create: (data: VaultEnvelope) => request<void>({ method: "POST", url: "/", data }),
  requestPasswordCode: () => request<VaultVerification>({ method: "POST", url: "/password/code" }),
  setPassword: ({ revision, challengeId }: VaultVerification, code: string, password: PasswordEnvelope) =>
    request<void>({ method: "PUT", url: "/password", data: { revision, challengeId, code, password } }),
  requestResetCode: (salt: string) => request<VaultVerification>({ method: "POST", url: "/reset/code", headers: { "X-Vault-Salt": salt } }),
  reset: (salt: string, { revision, challengeId }: VaultVerification, code: string, confirmation: string) =>
    request<void>({ method: "POST", url: "/reset", headers: { "X-Vault-Salt": salt }, data: { revision, challengeId, code, confirmation } }),
  putFile: (id: string, details: Sealed, file: Sealed, salt: string) =>
    request<void>({ method: "PUT", url: `/files/${id}`, headers: { "X-Vault-Salt": salt }, data: { details, file } }),
  file: (id: string) => request<Sealed>({ url: `/files/${id}` }),
  deleteFile: (id: string, salt: string) => request<void>({ method: "DELETE", url: `/files/${id}`, headers: { "X-Vault-Salt": salt } }),
};
