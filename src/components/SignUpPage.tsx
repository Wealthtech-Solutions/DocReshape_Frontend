import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit } from "./AuthLayout";
import SocialOptions from "./SocialOptions";
import { authReturnQuery, signupVerificationPath } from "@/services/authReturn";
import { authAPI } from "@/services/authService";

export default function SignUpPage() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const returnQuery = authReturnQuery(search);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name")).trim();
    const country = String(data.get("country")).trim();
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const confirmPassword = data.get("confirmPassword");
    const next: Record<string, string> = {};

    if (!name) next.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address.";
    if (password.length < 6) next.password = "Use at least 6 characters.";
    if (password !== confirmPassword) next.confirmPassword = "The passwords don’t match.";

    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const result = await authAPI.signup({ email, password, name, country });
      navigate(signupVerificationPath(result.challengeId, result.ownerSetup, search), {
        replace: true, state: { delivery: result.verification },
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create your account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create your account" description="Save your conversions and come back to them anytime.">
      <form className="auth-form" noValidate onSubmit={handleSubmit}>
        <div className="auth-field-row">
          <AuthField label="Full name" name="name" autoComplete="name" required error={errors.name} />
          <AuthField label="Country (optional)" name="country" autoComplete="country-name" />
        </div>
        <AuthField label="Email address" name="email" type="email" autoComplete="email" required error={errors.email} />
        <div className="auth-field-row">
          <AuthField label="Password" name="password" type="password" autoComplete="new-password" required hint="At least 6 characters" error={errors.password} />
          <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required error={errors.confirmPassword} />
        </div>
        {message && <AuthNotice>{message}</AuthNotice>}
        <p className="auth-hint">By creating an account, you agree to the <Link className="auth-link" to="/terms" target="_blank" rel="noreferrer">Terms &amp; Conditions</Link>. See the <Link className="auth-link" to="/privacy" target="_blank" rel="noreferrer">Privacy Policy</Link> for how we handle your data.</p>
        <AuthSubmit busy={busy}>{busy ? "Creating account…" : "Create account"}</AuthSubmit>
      </form>
      <SocialOptions mode="signup" disabled={busy} />
      <p className="auth-switch">Already have an account? <Link className="auth-link" to={"/signin" + returnQuery}>Sign in</Link></p>
    </AuthLayout>
  );
}
