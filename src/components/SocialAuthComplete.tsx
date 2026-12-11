import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";
import { completeSocialAuth } from "@/services/socialAuth";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit } from "./AuthLayout";

export default function SocialAuthComplete() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(hash.slice(1));
  const provider = params.get("provider");
  const code = params.get("code");
  const signIn = params.get("mode") === "signin";
  const { setUser, setIsAuthenticated } = useAppContext();
  const started = useRef(false);
  const [error, setError] = useState("");
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inProgress = useRef(false);
  const retryPath = signIn ? "/signin" : "/signup";

  const finish = useCallback(async (password?: string) => {
    if ((provider !== "google" && provider !== "apple") || !code) {
      setError("This sign-in link is incomplete. Go back and start again.");
      return;
    }
    if (inProgress.current) return;
    inProgress.current = true;
    setSubmitting(true);

    try {
      const result = await completeSocialAuth(provider, code, password);
      if (result.passwordRequired) {
        setPasswordRequired(true);
        return;
      }
      setUser(result.user);
      setIsAuthenticated(true);
      navigate("/" + (result.next ?? "convert"), { replace: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not finish signing in.");
    } finally {
      inProgress.current = false;
      setSubmitting(false);
    }
  }, [provider, code, navigate, setIsAuthenticated, setUser]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    void finish();
  }, [finish]);

  function confirmPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    if (typeof password === "string" && password) void finish(password);
  }

  return (
    <AuthLayout
      title={error ? "Sign-in incomplete" : passwordRequired ? "Connect your Google account" : "Signing you in…"}
      description={!error && passwordRequired ? "Confirm your DocReshape password once to use Google with your existing account." : undefined}
    >
      {error ? (
        <div className="auth-form">
          <AuthNotice>{error}</AuthNotice>
          <Link to={retryPath} replace className="auth-secondary">
            {signIn ? "Back to sign in" : "Back to sign up"}
          </Link>
        </div>
      ) : passwordRequired ? (
        <form className="auth-form" onSubmit={confirmPassword}>
          <AuthField label="DocReshape password" name="password" type="password" autoComplete="current-password" required disabled={submitting} />
          <AuthSubmit busy={submitting}>{submitting ? "Connecting…" : "Connect Google and sign in"}</AuthSubmit>
          <Link to="/forgot-password" className="auth-secondary">Forgot your DocReshape password?</Link>
        </form>
      ) : (
        <div className="auth-hint flex items-center gap-2" role="status">
          <LoaderCircle className="auth-spinner" size={18} aria-hidden />
          Finishing your sign-in.
        </div>
      )}
    </AuthLayout>
  );
}
