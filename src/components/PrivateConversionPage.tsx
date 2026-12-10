import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { privateVault, type VaultState } from "@/services/privateVault";
import { createVault, minVaultPassphraseLength, passphraseError, unlockVault } from "@/services/vaultCrypto";
import { forgetVault, matchesVault, readRememberedVault, rememberVault, vaultCredential, type VaultUnlock } from "@/services/rememberedVault";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PrivateFiles } from "./PrivateFiles";
import { LockError } from "./LockError";
import { VaultPassphraseForm, type VaultPassphraseMode } from "./VaultPassphraseForm";
import { VaultEraseForm } from "./VaultEraseForm";

type Setup = Awaited<ReturnType<typeof createVault>>;

export default function PrivateConversionPage({ userId, unlock, onUnlockChange, pendingFileName, onSavePending, onDiscardPending }: {
  userId: string; unlock?: VaultUnlock; onUnlockChange: (unlock?: VaultUnlock) => void;
  pendingFileName?: string; onSavePending: () => Promise<void>; onDiscardPending: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const next = params.get("next");
  const queryClient = useQueryClient();
  const queryKey = ["private-vault", userId] as const;
  const state = useQuery({ queryKey, queryFn: ({ signal }) => privateVault.state(signal), retry: false, gcTime: 0 });
  const vault = state.data?.vault;
  const key = unlock && matchesVault(unlock, vault) ? unlock.key : undefined;
  const token = localStorage.getItem("token");
  const stamp = vault && `${vault.revision}:${vault.password.salt}`;
  const [setup, setSetup] = useState<Setup>();
  const [backupSaved, setBackupSaved] = useState(false);
  const [passphraseMode, setPassphraseMode] = useState<VaultPassphraseMode | undefined>(() => params.get("manage") === "passphrase" ? "change" : undefined);
  const [erasing, setErasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [checkedDevice, setCheckedDevice] = useState<string>();
  const [rememberPrompt, setRememberPrompt] = useState<VaultUnlock>();
  const [rememberPending, setRememberPending] = useState(false);
  const [rememberError, setRememberError] = useState("");
  const [savingFile, setSavingFile] = useState(false);
  const [saveError, setSaveError] = useState("");
  const secure = Boolean(globalThis.crypto?.subtle);

  useEffect(() => {
    if (state.isSuccess && !vault && unlock) {
      onUnlockChange(undefined);
      setRememberPrompt(undefined);
    }
    if (!vault || !stamp || state.isFetching || !token) return;
    if (unlock) {
      if (matchesVault(unlock, vault)) setCheckedDevice(stamp);
      else {
        onUnlockChange(undefined);
        setRememberPrompt(undefined);
        setNotice("Your vault passphrase changed. Unlock History again.");
      }
      return;
    }
    if (checkedDevice === stamp || passphraseMode || erasing) return;
    let active = true;
    void readRememberedVault(userId, vault).catch(() => undefined).then((saved) => {
      if (!active || localStorage.getItem("token") !== token) return;
      setCheckedDevice(stamp);
      if (saved) onUnlockChange(saved);
    });
    return () => { active = false; };
  }, [vault, stamp, unlock, checkedDevice, state.isFetching, state.isSuccess, token, userId, onUnlockChange, passphraseMode, erasing]);

  function opened(next: VaultUnlock) {
    if (!token || localStorage.getItem("token") !== token) return;
    onUnlockChange(next);
    setRememberError("");
    setRememberPrompt(next);
  }

  async function saveDevice() {
    if (!rememberPrompt || rememberPending || !token) return;
    setRememberPending(true);
    setRememberError("");
    try {
      await rememberVault(userId, rememberPrompt);
      if (localStorage.getItem("token") !== token) return;
      onUnlockChange({ ...rememberPrompt, remembered: true });
      setRememberPrompt(undefined);
      setNotice("Browser access saved. History will open after you sign in.");
    } catch {
      setRememberError("Couldn’t save browser access. You can still use History until you sign out.");
    } finally {
      setRememberPending(false);
    }
  }

  async function lockVault() {
    setCheckedDevice(stamp);
    onUnlockChange(undefined);
    setMessage("");
    setNotice("");
    if (unlock?.remembered) {
      try { await forgetVault(userId); }
      catch { setMessage("History is locked. This browser couldn’t remove its saved access."); }
    }
  }

  async function savePending() {
    setSavingFile(true);
    setSaveError("");
    try {
      await onSavePending();
      setNotice("File saved to encrypted history.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Couldn’t save this file.");
    } finally {
      setSavingFile(false);
    }
  }

  function closePassphraseForm() {
    setPassphraseMode(undefined);
    if (params.has("manage")) {
      const remaining = new URLSearchParams(params);
      remaining.delete("manage");
      setParams(remaining, { replace: true });
    }
  }

  async function finishErase() {
    if (!token || localStorage.getItem("token") !== token) return;
    await queryClient.cancelQueries({ queryKey });
    if (localStorage.getItem("token") !== token) return;
    queryClient.setQueryData<VaultState>(queryKey, (current) => current ? { ...current, vault: null } : current);
    onUnlockChange(undefined);
    setRememberPrompt(undefined);
    setCheckedDevice(undefined);
    setSetup(undefined);
    setBackupSaved(false);
    setVisible(false);
    setMessage("");
    setErasing(false);
    setNotice("Encrypted History was deleted. Create a new vault to start over.");
    void forgetVault(userId).catch(() => {});
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !state.data || !secure || !state.isSuccess) return;
    const data = new FormData(event.currentTarget);
    const passphrase = String(data.get("passphrase") ?? "");
    if (vault && !passphrase) {
      setMessage("Enter your vault passphrase to continue.");
      return;
    }
    if (!vault) {
      const issue = passphraseError(passphrase) || (passphrase !== data.get("confirmation") ? "The passphrases do not match." : "");
      if (issue) { setMessage(issue); return; }
    }
    if (vault && new TextEncoder().encode(passphrase).length > 256) {
      setMessage("Use a passphrase no longer than 256 UTF-8 bytes.");
      return;
    }
    setMessage("");
    setVisible(false);
    setBusy(true);
    try {
      if (!vault) {
        setSetup(await createVault(passphrase, userId));
        setBackupSaved(false);
      } else {
        const latest = (await state.refetch({ throwOnError: true })).data?.vault;
        if (!latest) throw new Error("Your private vault could not be found.");
        opened({ key: await unlockVault(latest.password, passphrase, userId), ...vaultCredential(latest) });
      }
    } catch (error) {
      setMessage(error instanceof DOMException
        ? "This passphrase couldn’t unlock your vault."
        : error instanceof Error ? error.message : "Couldn’t open your private vault.");
    } finally {
      setBusy(false);
    }
  }

  async function finishSetup() {
    if (!setup || !backupSaved || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await privateVault.create(setup.envelope);
    } catch (error) {
      const existing = (await state.refetch()).data?.vault;
      if (existing?.recovery.data !== setup.envelope.recovery.data) {
        if (existing) setSetup(undefined);
        setMessage(error instanceof Error ? error.message : "Couldn’t create your private vault.");
        setBusy(false);
        return;
      }
    }
    const latest = (await state.refetch()).data?.vault;
    if (!latest || latest.password.salt !== setup.envelope.password.salt) {
      setMessage("Couldn’t confirm the vault setup. Try again.");
      setBusy(false);
      return;
    }
    opened({ key: setup.key, ...vaultCredential(latest) });
    closePassphraseForm();
    setSetup(undefined);
    setBusy(false);
  }

  const creating = !vault;
  const title = creating ? "Create your private vault" : "Unlock private history";
  const description = creating
    ? "Choose a vault passphrase so you can open your saved files on any device."
    : "Enter the vault passphrase you chose when you set up History.";

  if (key && vault && !rememberPrompt && next === "convert") return <Navigate to="/convert" replace />;
  if (key && vault && !rememberPrompt && next === "older") return <Navigate to="/history/older" replace />;

  return (
    <div className={key && vault && !passphraseMode ? "dc-workspace" : "dc-workspace dc-vault-shell"}>
      <header className="dc-workspace-header">
        <h1>Encrypted history</h1>
        {(pendingFileName || next === "convert") && !key && <p>Open your vault to save your conversion here.</p>}
        {notice && <p role="status" className="dc-lock-result">{notice}</p>}
      </header>
      {key && pendingFileName && <section className="dc-panel dc-lock-panel dc-lock-stack mb-4" aria-label="Save converted file">
        <div>
          <h2>Save this conversion</h2>
          <p className="break-all">{pendingFileName}</p>
        </div>
        <LockError message={saveError} />
        <div className="dc-lock-actions">
          <button type="button" className="dc-button" disabled={savingFile} onClick={() => void savePending()}>{savingFile ? "Saving…" : "Save to encrypted history"}</button>
          <button type="button" className="dc-text-button dc-lock-secondary" disabled={savingFile} onClick={onDiscardPending}>Dismiss</button>
        </div>
      </section>}
      {!secure ? <LockError message="Encrypted history requires a secure HTTPS connection or localhost." /> : (
        <div className="dc-workspace-grid">
          {erasing && vault ? (
            <VaultEraseForm key={stamp} salt={vault.password.salt} close={() => setErasing(false)} onComplete={finishErase} />
          ) : passphraseMode && vault ? (
            <VaultPassphraseForm key={passphraseMode} mode={passphraseMode} userId={userId} vault={vault} onCancel={closePassphraseForm} onComplete={async ({ key: changedKey, password, revision }) => {
              const next = { key: changedKey, salt: password.salt, revision };
              queryClient.setQueryData<VaultState>(queryKey, (current) =>
                current?.vault ? { ...current, vault: { ...current.vault, password, revision } } : current);
              onUnlockChange(next);
              closePassphraseForm();
              setNotice("Vault passphrase updated. Use it the next time you unlock on any device.");
              void state.refetch();
              await forgetVault(userId).catch(() => {});
              if (localStorage.getItem("token") === token) {
                setRememberError("");
                setRememberPrompt(next);
              }
            }} />
          ) : key && vault && state.data ? (
            <PrivateFiles userId={userId} vaultKey={key} limits={state.data.limits} vault={vault} refresh={async () => { await state.refetch(); }} remembered={unlock?.remembered} onLock={() => void lockVault()} onChangePassphrase={() => { setNotice(""); setPassphraseMode("change"); }} />
          ) : (
            <section className="dc-panel dc-lock-panel dc-lock-stack" aria-label="Private vault access">
              {setup ? (
                <>
                  <div className="dc-lock-intro">
                    <span className="dc-tool-icon"><KeyRound size={21} aria-hidden /></span>
                    <div><h2>Save your recovery key</h2><p>You’ll need this key if you forget your vault passphrase. If you lose both, DocReshape can’t unlock your files.</p></div>
                  </div>
                  <div className="dc-lock-result">
                    <code className="block select-all break-all text-sm">{setup.recoveryCode}</code>
                    <label className="mt-2 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={backupSaved} onChange={(event) => setBackupSaved(event.target.checked)} /> I saved my recovery key</label>
                  </div>
                  <LockError message={message} />
                  <div className="dc-lock-actions"><button type="button" disabled={!backupSaved || busy} onClick={() => void finishSetup()} className="dc-button">{busy ? "Creating vault…" : "Finish setup"}</button></div>
                </>
              ) : state.isPending || (vault && checkedDevice !== stamp && !state.isError) ? <p className="dc-lock-status" role="status"><LoaderCircle size={17} className="motion-safe:animate-spin" aria-hidden /> Loading private history…</p> : state.isError ? (
                <>
                  <LockError message={state.error.message} />
                  <div className="dc-lock-actions"><button type="button" className="dc-text-button dc-lock-secondary" onClick={() => void state.refetch()}>Try again</button></div>
                </>
              ) : (
                <>
                  <div className="dc-lock-intro">
                    <span className="dc-tool-icon"><LockKeyhole size={21} aria-hidden /></span>
                    <div><h2>{title}</h2><p>{description}</p></div>
                  </div>
                  <form className="dc-lock-stack" onSubmit={(event) => void submit(event)} key={title} noValidate>
                    <fieldset className="dc-lock-fields" disabled={busy} onChange={() => setMessage("")}>
                      <div className="dc-lock-label">
                        <label htmlFor="vault-passphrase">Vault passphrase</label>
                        <span className="dc-lock-input-wrap">
                          <input id="vault-passphrase" className="dc-lock-input" type={visible ? "text" : "password"} name="passphrase" autoComplete={creating ? "new-password" : "current-password"} required maxLength={256} aria-invalid={Boolean(message)} aria-describedby={[creating && "vault-passphrase-help", message && "vault-access-error"].filter(Boolean).join(" ") || undefined} />
                          <button type="button" className="dc-lock-reveal" aria-label={visible ? "Hide passphrase" : "Show passphrase"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
                        </span>
                      </div>
                      {creating && <>
                        <p id="vault-passphrase-help" className="dc-lock-hint">At least {minVaultPassphraseLength} characters. A few unrelated words work well.</p>
                        <label className="dc-lock-label">Confirm passphrase<input className="dc-lock-input" type={visible ? "text" : "password"} name="confirmation" autoComplete="new-password" required maxLength={256} aria-describedby={message ? "vault-access-error" : undefined} /></label>
                      </>}
                    </fieldset>
                    <LockError id="vault-access-error" message={message} />
                    <div className="dc-lock-actions">
                      <button type="submit" disabled={busy} className="dc-button">{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden /> : <LockKeyhole size={16} aria-hidden />}{busy ? "Working…" : creating ? "Create vault" : "Unlock vault"}</button>
                      {vault && <button type="button" className="dc-text-button dc-lock-secondary" disabled={busy} onClick={() => { setPassphraseMode("recover"); setVisible(false); setMessage(""); }}>Use recovery key</button>}
                    </div>
                  </form>
                  {vault && <div className="dc-vault-erase-footer">
                    <p>Lost your passphrase and recovery key?</p>
                    <button type="button" className="dc-text-button dc-vault-erase-link" disabled={busy} onClick={() => {
                      setErasing(true);
                      setVisible(false);
                      setMessage("");
                      setNotice("");
                    }}><Trash2 size={16} aria-hidden />Delete encrypted History and start over</button>
                  </div>}
                </>
              )}
            </section>
          )}
          <aside className="dc-panel dc-side-panel" aria-label="History privacy">
            <h2 className="flex items-center gap-2"><ShieldCheck size={18} aria-hidden /> Why encrypt saved files?</h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed">
              <p>When you save a conversion to History, DocReshape stores a copy so you can open it on another device. Encryption keeps the file unreadable to anyone who only has access to our storage.</p>
              <div>
                <h3 className="font-semibold">What’s protected</h3>
                <p>Your original file stays in your browser. Before sending the saved copy, your browser encrypts the file and its name.</p>
              </div>
              <div>
                <h3 className="font-semibold">Who can read it</h3>
                <p>DocReshape can see which account saved the copy and how large it is. Your vault passphrase lets your browser open it. DocReshape can’t read its name or contents.</p>
              </div>
              <div>
                <h3 className="font-semibold">If you forget your passphrase</h3>
                <p>Keep your recovery key somewhere safe so you can set a new passphrase. If you lose both, DocReshape can’t unlock the vault for you.</p>
              </div>
            </div>
            {next !== "convert" && <Link to="/convert">Convert a file</Link>}
            {key && <Link to="/history/older">Move older conversions</Link>}
          </aside>
        </div>
      )}
      <Dialog open={Boolean(rememberPrompt)} onOpenChange={(open) => { if (!open && !rememberPending) setRememberPrompt(undefined); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open History without your vault passphrase?</DialogTitle>
            <DialogDescription>You’ll still sign in as usual. This browser can then open History without asking for your vault passphrase. Save access only on a browser you use privately.</DialogDescription>
          </DialogHeader>
          <LockError message={rememberError} />
          <DialogFooter>
            <button type="button" className="dc-text-button dc-lock-secondary" disabled={rememberPending} onClick={() => setRememberPrompt(undefined)}>Ask next time</button>
            <button type="button" className="dc-button" disabled={rememberPending} onClick={() => void saveDevice()}>{rememberPending ? "Saving access…" : "Save access on this browser"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

