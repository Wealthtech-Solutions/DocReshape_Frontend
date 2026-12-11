import { useState } from "react";
import { useLocation } from "react-router-dom";
import { continueWith, type AuthMode, type SocialProvider } from "@/services/socialAuth";
import { AuthNotice } from "./AuthLayout";
import { authReturnTo } from "@/services/authReturn";

const errors = new Map([
  ["google-unavailable", "Google sign-in is not configured yet."],
  ["apple-unavailable", "Apple sign-in is not configured yet."],
  ["restart", "This sign-in request expired or could not be verified. Try again."],
  ["cancelled", "Sign-in was cancelled. Try again or use your email."],
  ["account-unavailable", "This provider could not open an account. If you already have one, use your original sign-in method."],
  ["failed", "Could not finish signing in. Try again."],
]);

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.2 3.6l6.85-6.85C35.89 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.76 7.17l7.73 6C44.42 38.02 46.98 31.88 46.98 24.55Z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.3 14.3 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.91 23.91 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.81l-7.73-6c-2.15 1.45-4.92 2.31-8.18 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35-4.88-5.03-4.16-12.69 1.38-12.97 1.34.07 2.27.74 3.05.8 1.17-.24 2.29-.92 3.54-.83 1.5.12 2.63.71 3.38 1.77-3.1 1.86-2.36 5.95.48 7.09-.57 1.5-1.31 2.99-2.46 4.15ZM12 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
    </svg>
  );
}

const providers = [
  { id: "google", label: "Google", Mark: GoogleMark },
  { id: "apple", label: "Apple", Mark: AppleMark },
] as const;

export default function SocialOptions({ mode, disabled = false }: { mode: AuthMode; disabled?: boolean }) {
  const { hash, search } = useLocation();
  const [pending, setPending] = useState<SocialProvider>();
  const [message, setMessage] = useState("");
  const [appleComingSoon, setAppleComingSoon] = useState(false);
  const callbackError = new URLSearchParams(hash.slice(1)).get("error");
  const error = message || errors.get(callbackError ?? "");

  const openProvider = async (provider: SocialProvider) => {
    if (provider === "apple") {
      setAppleComingSoon(true);
      return;
    }

    setAppleComingSoon(false);
    setPending(provider);
    setMessage("");
    try {
      await continueWith(provider, mode, authReturnTo(new URLSearchParams(search).get("next")));
    } catch {
      setPending(undefined);
      setMessage("Could not start sign-in. Try again from a secure connection.");
    }
  };

  return (
    <div className="auth-social">
      <div className="auth-divider">Or continue with</div>
      <div className="auth-providers">
        {providers.map(({ id, label, Mark }) => (
          <button
            key={id}
            type="button"
            className="auth-provider"
            aria-label={"Continue with " + label}
            aria-busy={pending === id}
            disabled={disabled || Boolean(pending)}
            onClick={() => void openProvider(id)}
          >
            <Mark />
            {pending === id ? "Opening…" : label}
          </button>
        ))}
      </div>
      {appleComingSoon ? (
        <AuthNotice positive>
          {mode === "signup"
            ? "Sign in with Apple is coming soon. For now, sign up with Google or your email."
            : "Sign in with Apple is coming soon. For now, sign in with Google or your email and password."}
        </AuthNotice>
      ) : error && <AuthNotice>{error}</AuthNotice>}
    </div>
  );
}
