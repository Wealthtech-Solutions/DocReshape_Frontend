import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit } from "./AuthLayout";
import SocialOptions from "./SocialOptions";
import { authReturnQuery } from "@/services/authReturn";

interface SignInPageProps {
  onSignIn: (email: string, password: string) => Promise<void>;
}

export default function SignInPage({ onSignIn }: SignInPageProps) {
  const { search } = useLocation();
  const returnQuery = authReturnQuery(search);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const next: Record<string, string> = {};

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";

    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      await onSignIn(email, password);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not sign you in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" description="Sign in to convert files and view your history.">
      <form className="auth-form" noValidate onSubmit={handleSubmit}>
        <AuthField label="Email address" name="email" type="email" autoComplete="email" required error={errors.email} />
        <AuthField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.password}
          action={<Link className="auth-link" to="/forgot-password">Forgot password?</Link>}
        />
        {message && <AuthNotice>{message}</AuthNotice>}
        <AuthSubmit busy={busy}>{busy ? "Signing in…" : "Sign in"}</AuthSubmit>
      </form>
      <SocialOptions mode="signin" disabled={busy} />
      <p className="auth-switch">New to DocReshape? <Link className="auth-link" to={"/signup" + returnQuery}>Create an account</Link></p>
    </AuthLayout>
  );
}
