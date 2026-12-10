import { useId, useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { privateVault, type PasswordEnvelope, type VaultEnvelope, type VaultVerification } from "@/services/privateVault";
import { changeVaultPassphrase, minVaultPassphraseLength, passphraseError, recoverVault } from "@/services/vaultCrypto";
import { LockError } from "./LockError";

export type VaultPassphraseMode = "change" | "recover";

function VaultSecretField({ label, name, autoComplete, describedBy }: {
  label: string;
  name: string;
  autoComplete: string;
  describedBy?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="dc-lock-label">
      <label htmlFor={id}>{label}</label>
      <span className="dc-lock-input-wrap">
        <input id={id} className="dc-lock-input" name={name} type={visible ? "text" : "password"}
          autoComplete={autoComplete} aria-describedby={describedBy} required maxLength={256} />
        <button type="button" className="dc-lock-reveal" aria-controls={id}
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setVisible((wasVisible) => !wasVisible)}>
          {visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
      </span>
    </div>
  );
}

export function VaultPassphraseForm({ mode, userId, vault, onComplete, onCancel }: {
  mode: VaultPassphraseMode;
  userId: string;
  vault: VaultEnvelope & { revision: number };
  onComplete: (update: { key: CryptoKey; password: PasswordEnvelope; revision: number }) => void;
  onCancel: () => void;
}) {
  const [verification, setVerification] = useState<VaultVerification>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const recovering = mode === "recover";

  async function sendCode() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const next = await privateVault.requestPasswordCode();
      if (next.revision !== vault.revision) {
        setMessage("The vault changed on another device. Reopen this page before trying again.");
        return;
      }
      setVerification(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t send an email code.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verification || busy) return;
    const data = new FormData(event.currentTarget);
    const secret = String(data.get("vaultSecret") ?? "");
    const next = String(data.get("newPassphrase") ?? "");
    const code = String(data.get("emailCode") ?? "").trim();
    if (!/^\d{6}$/.test(code)) { setMessage("Enter the six-digit code from your email."); return; }
    if (!secret.trim()) { setMessage(recovering ? "Enter your saved recovery key." : "Enter your current vault passphrase."); return; }
    const issue = passphraseError(next) || (next !== data.get("confirmation") ? "The new passphrases do not match." : "");
    if (issue) { setMessage(issue); return; }
    if (!recovering && secret === next) { setMessage("Choose a different vault passphrase."); return; }

    const token = localStorage.getItem("token");
    setBusy(true);
    setMessage("");
    try {
      const result = recovering ? await recoverVault(vault.recovery, secret, next, userId) :
        await changeVaultPassphrase(vault.password, secret, next, userId);
      if (!token || localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in and start again.");
      await privateVault.setPassword(verification, code, result.password);
      onComplete({ ...result, revision: verification.revision + 1 });
    } catch (error) {
      setMessage(error instanceof DOMException
        ? recovering ? "This recovery key couldn’t unlock your vault." : "Your current vault passphrase is incorrect."
        : error instanceof Error ? error.message : "Couldn’t update the vault passphrase.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="dc-panel dc-vault-reset" aria-labelledby="passphrase-change-title">
      <header className="dc-vault-reset-header">
        <span className="dc-tool-icon"><KeyRound size={21} aria-hidden /></span>
        <div>
          <h2 id="passphrase-change-title">{recovering ? "Recover your private vault" : "Change vault passphrase"}</h2>
          <p>{recovering ? "Use your saved recovery key to set a new vault passphrase." : "Verify your email and enter your current passphrase to set a new one."}</p>
        </div>
      </header>
      <ol className="dc-vault-reset-steps" aria-label="Reset progress">
        <li aria-current={verification ? undefined : "step"}><span aria-hidden>{verification ? <Check size={15} /> : "1"}</span>Verify email</li>
        <li aria-current={verification ? "step" : undefined}><span aria-hidden>2</span>Set passphrase</li>
      </ol>
      <div className="dc-vault-reset-body">
        {verification ? (
          <form className="dc-lock-stack" onSubmit={(event) => void submit(event)} key={verification.challengeId} noValidate>
            <div className="dc-vault-reset-notice" role="status">
              <Mail size={18} aria-hidden />
              <div><strong>Check your email</strong><p>The code sent to {verification.maskedEmail} expires in 10 minutes.</p></div>
            </div>
            <fieldset className="dc-lock-fields" disabled={busy}>
              <label className="dc-lock-label">Email verification code<input autoFocus className="dc-lock-input dc-vault-reset-code" name="emailCode" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required /></label>
              <VaultSecretField label={recovering ? "Recovery key" : "Current vault passphrase"}
                name="vaultSecret" autoComplete={recovering ? "off" : "current-password"} />
              <div className="dc-vault-reset-pair">
                <VaultSecretField label="New vault passphrase" name="newPassphrase" autoComplete="new-password"
                  describedBy="change-passphrase-length" />
                <VaultSecretField label="Confirm new passphrase" name="confirmation" autoComplete="new-password" />
              </div>
              <p className="dc-lock-hint" id="change-passphrase-length">At least {minVaultPassphraseLength} characters. Use something different from your account password.</p>
            </fieldset>
            <LockError message={message} />
            <div className="dc-lock-actions">
              <button type="submit" disabled={busy} className="dc-button">{busy ? "Updating…" : recovering ? "Reset vault passphrase" : "Save new passphrase"}</button>
              <button type="button" disabled={busy} className="dc-text-button dc-lock-secondary" onClick={() => void sendCode()}>Resend code</button>
              <button type="button" disabled={busy} className="dc-text-button" onClick={onCancel}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className="dc-lock-stack">
            <p className="dc-lock-note">We’ll send a six-digit code to the email address linked to your vault.</p>
            <LockError message={message} />
            <div className="dc-lock-actions">
              <button type="button" disabled={busy} className="dc-button" onClick={() => void sendCode()}><Mail size={16} aria-hidden />{busy ? "Sending code…" : "Send email code"}</button>
              <button type="button" disabled={busy} className="dc-text-button dc-lock-secondary" onClick={onCancel}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
