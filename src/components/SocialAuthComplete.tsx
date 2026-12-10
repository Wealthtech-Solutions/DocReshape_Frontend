import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";
import { completeSocialAuth } from "@/services/socialAuth";
import { AuthLayout, AuthNotice } from "./AuthLayout";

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

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);

    if ((provider !== "google" && provider !== "apple") || !code) {
      setError("This sign-in link is incomplete. Go back and start again.");
      return;
    }

    void completeSocialAuth(provider, code).then(({ user, next }) => {
      setUser(user);
      setIsAuthenticated(true);
      navigate("/" + (next ?? "convert"), { replace: true });
    }).catch((failure: unknown) => {
      setError(failure instanceof Error ? failure.message : "Could not finish signing in.");
    });
  }, [provider, code, navigate, setIsAuthenticated, setUser]);

  return (
    <AuthLayout title={error ? "Sign-in incomplete" : "Signing you in…"}>
      {error ? (
        <div className="auth-form">
          <AuthNotice>{error}</AuthNotice>
          <Link to={signIn ? "/signin" : "/signup"} replace className="auth-secondary">
            {signIn ? "Back to sign in" : "Back to sign up"}
          </Link>
        </div>
      ) : (
        <div className="auth-hint flex items-center gap-2" role="status">
          <LoaderCircle className="auth-spinner" size={18} aria-hidden />
          Finishing your sign-in.
        </div>
      )}
    </AuthLayout>
  );
}
