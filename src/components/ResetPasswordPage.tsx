import { useState, type FormEvent } from "react";
import { Check, Circle } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authAPI } from "@/services/authService";
import { toast } from "@/components/ui/use-toast";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit, BackToSignIn } from "./AuthLayout";

const passwordRequirements = [
  { label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { label: 'One lowercase letter', test: (v: string) => /[a-z]/.test(v) },
  { label: 'One uppercase letter', test: (v: string) => /[A-Z]/.test(v) },
  { label: 'One number', test: (v: string) => /[0-9]/.test(v) },
  { label: 'One special character', test: (v: string) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(v) },
];

export default function ResetPasswordPage() {
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const { hash, state } = useLocation();
  const ownerSetup = query.get("owner") === "1";
  const challengeId = query.get("challenge");
  const token = (ownerSetup ? new URLSearchParams(hash.slice(1)).get("token") : null) ?? query.get("token");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(() =>
    state?.delivery === "cooldown" ? "Wait one minute before requesting a fresh code." :
    state?.delivery && state.delivery !== "sent" ? "We couldn’t send the code. Request a new one to continue." : ""
  );
  const [busy, setBusy] = useState(false);
  const checks = passwordRequirements.map(({ label, test }) => ({ label, passed: test(password) }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || (!challengeId && !token)) return;
    const fields = new FormData(event.currentTarget);
    const code = String(fields.get("code") ?? "").trim();
    const confirm = fields.get("confirmPassword");
    if (!checks.every((check) => check.passed)) {
      setMessage("Meet the password requirements below before saving.");
      return;
    }
    if (password !== confirm) {
      setMessage("The passwords don’t match.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const proof = challengeId ? { challengeId, code } : { token: token! };
      const result = await authAPI.resetPassword(proof, password);
      toast({
        title: result.ownerVerified ? "Email verified" : "Password updated",
        description: "Sign in with your new password.",
      });
      navigate(result.adminReady ? "/signin?next=admin" : "/signin", { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not reset your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title={ownerSetup ? "Finish Super Admin setup" : "Reset your password"}
      description={challengeId ? "Check your inbox for a six-digit code. It expires in 10 minutes." : token ? "Choose a new password for your account." : undefined}
    >
      {challengeId || token ? (
        <form className="auth-form" onSubmit={handleSubmit}>
          {challengeId && (
            <AuthField
              label="Email code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          )}
          <AuthField
            label="New password"
            name="password"
            autoComplete="new-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required />
          {message && <AuthNotice>{message}</AuthNotice>}
          <ul className="auth-checks" aria-label="Password requirements">
            {checks.map(({ label, passed }) => (
              <li className={passed ? "auth-check-passed" : undefined} key={label}>
                {passed ? <Check size={14} aria-label="Met" /> : <Circle size={11} aria-label="Required" />}
                {label}
              </li>
            ))}
          </ul>
          <AuthSubmit busy={busy}>{busy ? "Updating password…" : ownerSetup ? "Verify email and save password" : "Update password"}</AuthSubmit>
          <Link to="/forgot-password" className="auth-link">Request a new code</Link>
        </form>
      ) : (
        <div className="auth-form">
          <AuthNotice>Request a code to reset your password.</AuthNotice>
          <Link to="/forgot-password" className="auth-secondary">Request a reset code</Link>
        </div>
      )}
      <BackToSignIn />
    </AuthLayout>
  );
}
