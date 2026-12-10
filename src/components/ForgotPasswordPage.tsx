import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { authAPI } from "@/services/authService";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit, BackToSignIn } from "./AuthLayout";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setNotice("");

    try {
      const { challengeId } = await authAPI.forgotPassword(email);
      navigate("/reset-password?" + new URLSearchParams({ challenge: challengeId }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not send the reset code.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Forgot your password?" description="Enter the email address you used to create your account.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <AuthField label="Email address" name="email" type="email" autoComplete="email" required />
        {notice && <AuthNotice>{notice}</AuthNotice>}
        <AuthSubmit busy={busy}>{busy ? "Sending code…" : "Send reset code"}</AuthSubmit>
      </form>
      <BackToSignIn />
    </AuthLayout>
  );
}
