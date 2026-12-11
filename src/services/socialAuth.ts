import axios from "axios";
import { AuthService } from "./authService";
import { apiOrigin } from "./apiOrigin";
import { authReturnTo } from "./authReturn";

export type SocialProvider = "google" | "apple";
export type AuthMode = "signin" | "signup";

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function verifierKey(provider: SocialProvider) {
  return "docconvert.oauth." + provider;
}

export async function continueWith(provider: SocialProvider, mode: AuthMode, next: ReturnType<typeof authReturnTo>) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(verifierKey(provider), verifier);
  sessionStorage.setItem(verifierKey(provider) + ".next", next ?? "");
  const url = new URL(apiOrigin + "/ducconverter/auth/oauth/" + provider + "/start", window.location.origin);
  url.searchParams.set("mode", mode);
  url.searchParams.set("challenge", base64url(new Uint8Array(hash)));
  window.location.assign(url);
}

export async function completeSocialAuth(provider: SocialProvider, code: string, password?: string) {
  const key = verifierKey(provider);
  const verifier = sessionStorage.getItem(key);
  if (!verifier) throw new Error("Start again in the tab where you want to sign in.");

  let passwordRequired = false;
  try {
    const { data } = await AuthService.post("/oauth/exchange", { code, verifier, password });
    localStorage.setItem("token", data.token);
    return { passwordRequired: false as const, user: data.user, next: authReturnTo(sessionStorage.getItem(key + ".next")) };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (password === undefined && error.response?.status === 409 && error.response.data?.code === "google-password-required") {
        passwordRequired = true;
        return { passwordRequired: true as const };
      }
      throw new Error(error.response?.data?.message || "Could not finish signing in. Please try again.");
    }
    throw error;
  } finally {
    if (!passwordRequired) {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(key + ".next");
    }
  }
}
