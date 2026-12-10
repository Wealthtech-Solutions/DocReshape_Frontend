import { useState, type FormEvent } from "react";
import { Mail, Trash2 } from "lucide-react";
import { eraseHistoryConfirmation, privateVault, type VaultVerification } from "@/services/privateVault";
import { LockError } from "./LockError";

export function VaultEraseForm({ salt, close, onComplete }: {
  salt: string;
  close: () => void;
  onComplete: () => Promise<void>;
}) {
  const [verification, setVerification] = useState<VaultVerification>();
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const validCode = /^\d{6}$/.test(code);

  async function sendCode() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setVerification(await privateVault.requestResetCode(salt));
      setCode("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t send the confirmation code.");
    } finally {
      setBusy(false);
    }
  }

  async function erase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verification || busy || !validCode || confirmation !== eraseHistoryConfirmation) return;
    setBusy(true);
    setMessage("");
    try {
      await privateVault.reset(salt, verification, code, confirmation);
      await onComplete();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t delete encrypted History. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="dc-panel dc-vault-reset dc-vault-erase" aria-labelledby="vault-erase-title">
    <header className="dc-vault-reset-header">
      <span className="dc-tool-icon"><Trash2 size={21} aria-hidden /></span>
      <div>
        <h2 id="vault-erase-title">Delete encrypted History</h2>
        <p>Start over with a new vault and recovery key.</p>
      </div>
    </header>
    <div className="dc-vault-reset-body dc-lock-stack">
      <div className="dc-vault-erase-warning">
        <strong>This permanently deletes every file saved in this vault.</strong>
        <p>If you can still open History on another device, download any files you want to keep first.</p>
      </div>
      {verification ? <form className="dc-lock-stack" onSubmit={(event) => void erase(event)}>
        <div className="dc-vault-reset-notice" role="status">
          <Mail size={18} aria-hidden />
          <div><strong>Check your email</strong><p>We sent a six-digit deletion code to {verification.maskedEmail}. It expires in 10 minutes.</p></div>
        </div>
        <fieldset className="dc-lock-fields" disabled={busy}>
          <label className="dc-lock-label">
            Email verification code
            <input autoFocus className="dc-lock-input dc-vault-reset-code" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.trim())} required />
          </label>
          <label className="dc-lock-label">
            <span>Type <strong>{eraseHistoryConfirmation}</strong> to confirm</span>
            <input className="dc-lock-input" autoComplete="off" spellCheck={false} maxLength={eraseHistoryConfirmation.length}
              value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
          </label>
        </fieldset>
        <LockError message={message} />
        <div className="dc-lock-actions">
          <button type="submit" className="dc-button dc-vault-erase-button" disabled={busy || !validCode || confirmation !== eraseHistoryConfirmation}>
            {busy ? "Deleting…" : "Permanently delete History"}
          </button>
          <button type="button" className="dc-text-button dc-lock-secondary" onClick={() => void sendCode()} disabled={busy}>Resend code</button>
          <button type="button" className="dc-text-button" onClick={close} disabled={busy}>Cancel</button>
        </div>
      </form> : <>
        <p className="dc-lock-note">We’ll send a confirmation code to the email address linked to your vault.</p>
        <LockError message={message} />
        <div className="dc-lock-actions">
          <button type="button" className="dc-button" onClick={() => void sendCode()} disabled={busy}>
            <Mail size={16} aria-hidden />{busy ? "Sending code…" : "Send confirmation code"}
          </button>
          <button type="button" className="dc-text-button dc-lock-secondary" onClick={close} disabled={busy}>Cancel</button>
        </div>
      </>}
    </div>
  </section>;
}
