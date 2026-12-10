import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthField, AuthLayout, AuthNotice, AuthSubmit, BackToSignIn } from "./AuthLayout";
import { authAPI } from "@/services/authService";
import { authReturnTo } from "@/services/authReturn";
import { useAppContext } from "@/contexts/AppContext";
import { toast } from "@/components/ui/use-toast";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { state, hash } = useLocation();
  const navigate = useNavigate();
  const { setUser, setIsAuthenticated } = useAppContext();
  const challengeId = params.get("challenge");
  const stopToken = new URLSearchParams(hash.slice(1)).get("stop");
  const [busy, setBusy] = useState<"verify" | "resend" | "stop">();
  const [stopped, setStopped] = useState(false);
  const [notice, setNotice] = useState<{ message: string; positive?: boolean } | undefined>(() =>
    state?.delivery === "cooldown" ? { message: "Wait one minute before requesting a fresh code." } :
    state?.delivery && state.delivery !== "sent" ? { message: "We couldn’t send the code. Try sending it again." } : undefined
  );

  const verify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challengeId || busy) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setBusy("verify");
    setNotice(undefined);
    try {
      const { user } = await authAPI.verifySignup(challengeId, code);
      setUser(user);
      setIsAuthenticated(true);
      navigate("/" + (authReturnTo(params.get("next")) ?? "convert"), { replace: true });
      toast({ title: "Email verified", variant: "success" });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "Could not verify your email." });
    } finally {
      setBusy(undefined);
    }
  };

  const resend = async () => {
    if (!challengeId || busy) return;
    setBusy("resend");
    setNotice(undefined);
    try {
      await authAPI.resendSignupCode(challengeId);
      setNotice({ message: "We sent a new code.", positive: true });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "Could not send a new code." });
    } finally {
      setBusy(undefined);
    }
  };

  const stop = async () => {
    if (!stopToken || busy) return;
    setBusy("stop");
    setNotice(undefined);
    try {
      await authAPI.stopSignupReminders(stopToken);
      setStopped(true);
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "Could not stop signup reminders." });
    } finally {
      setBusy(undefined);
    }
  };

  if (stopToken) return (
    <AuthLayout title="Signup reminders">
      <div className="auth-form">
        {stopped ? <AuthNotice positive>Signup reminders have been stopped.</AuthNotice> :
          <button type="button" className="auth-secondary" disabled={Boolean(busy)} onClick={stop}>Stop reminder emails</button>}
        {notice && <AuthNotice>{notice.message}</AuthNotice>}
      </div>
    </AuthLayout>
  );

  return (
    <AuthLayout title="Verify your email" description={challengeId ? "Enter the six-digit confirmation code sent to your email." : undefined}>
      {challengeId && /^[a-f0-9]{32}$/.test(challengeId) ? (
        <form className="auth-form" onSubmit={verify}>
          <AuthField label="Email code" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"
            maxLength={6} hint="The code expires after 10 minutes." required />
          {notice && <AuthNotice positive={notice.positive}>{notice.message}</AuthNotice>}
          <AuthSubmit busy={Boolean(busy)}>{busy === "verify" ? "Verifying…" : "Verify email"}</AuthSubmit>
          <button type="button" className="auth-secondary" disabled={Boolean(busy)} onClick={resend}>
            {busy === "resend" ? "Sending code…" : "Send a new code"}
          </button>
        </form>
      ) : <AuthNotice>This signup session is missing or invalid.</AuthNotice>}
      <Link to="/forgot-password" className="auth-link">Recover your account</Link>
      <BackToSignIn />
    </AuthLayout>
  );
}
