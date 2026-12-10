import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, CheckCircle2, Eye, EyeOff, FileText, LoaderCircle, LockKeyhole, ShieldCheck, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { isPdf, lockPasswordError, maxLockBytes, type LockReply, type LockRequest } from "@/services/documentLock";
import { billingAccountKey, billingService, useBillingAccount, type BillingAccount } from "@/services/billingService";

import { LockError } from "./LockError";

type PendingFile = { file: Blob; name: string; requestId: string };
type LockProblem = { area: "file" | "password" | "confirmation" | "job"; message: string };

export default function LockDocumentPage({ userId }: { userId?: string }) {
  const billing = useBillingAccount(userId);
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File>();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LockProblem>();
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<{ url: string; name: string }>();
  const [pendingFile, setPendingFile] = useState<PendingFile>();
  const worker = useRef<Worker>();
  const picker = useRef<HTMLInputElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  const confirmationRequest = useRef<AbortController>();
  const outOfLocks = billing.data?.lockRemaining === 0;
  const canLock = Boolean(userId && billing.data && !outOfLocks);

  useEffect(() => () => {
    worker.current?.terminate();
    confirmationRequest.current?.abort();
  }, []);
  useEffect(() => {
    if (!result) return;
    download.current?.focus();
    return () => URL.revokeObjectURL(result.url);
  }, [result]);

  function chooseFile(next: File) {
    setResult(undefined);
    setError(undefined);
    if (!next.size || next.size > maxLockBytes) {
      setFile(undefined);
      setError({ area: "file", message: next.size ? "Choose a document no larger than 25 MB." : "Choose a file with content." });
      return;
    }
    setFile(next);
  }

  async function confirmOutput(output: PendingFile) {
    if (!userId || confirmationRequest.current) return;
    const request = new AbortController();
    confirmationRequest.current = request;
    setBusy(true);
    setError(undefined);
    try {
      const { accepted, remaining } = await billingService.completeLock(output.requestId, request.signal);
      if (request.signal.aborted) return;
      const key = billingAccountKey(userId);
      queryClient.setQueryData<BillingAccount>(key, (account) => account && { ...account, lockRemaining: remaining });
      void queryClient.invalidateQueries({ queryKey: key });
      setPendingFile(undefined);
      if (accepted) {
        setResult({ url: URL.createObjectURL(output.file), name: output.name });
      } else {
        setError({ area: "job", message: "Your free lock has already been used this month. Compare plans for unlimited locks." });
      }
    } catch {
      if (!request.signal.aborted) setError({ area: "job", message: "Could not confirm your lock allowance. Retry to download this copy." });
    } finally {
      confirmationRequest.current = undefined;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  function lockDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy || !canLock || pendingFile) return;
    setResult(undefined);
    const problem = lockPasswordError(password);
    if (problem) {
      setError({ area: "password", message: problem });
      return;
    }
    if (confirmation !== password) {
      setError({ area: "confirmation", message: confirmation ? "The passwords do not match." : "Enter the password again to confirm it." });
      return;
    }
    setError(undefined);

    const failed = () => {
      worker.current?.terminate();
      worker.current = undefined;
      setBusy(false);
      setError({ area: "job", message: "Could not start document protection. Reload the page and try again." });
    };
    try {
      const job = new Worker(new URL("../services/documentLock.worker.ts", import.meta.url), { type: "module" });
      worker.current = job;
      setBusy(true);
      job.onerror = failed;
      job.onmessageerror = failed;
      job.onmessage = ({ data }: MessageEvent<LockReply>) => {
        job.terminate();
        worker.current = undefined;
        if ("error" in data) {
          setBusy(false);
          setError({ area: "job", message: data.error });
        } else {
          const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
          const output = { ...data, requestId };
          setPendingFile(output);
          setFile(undefined);
          setPassword("");
          setConfirmation("");
          setVisible(false);
          void confirmOutput(output);
        }
      };
      job.postMessage({ file, password } satisfies LockRequest);
    } catch {
      failed();
    }
  }

  const allowance = outOfLocks
    ? "You’ve used your Free lock for this month."
    : billing.data?.lockRemaining === null
      ? "Unlimited document locks are included in your plan."
      : "1 free document lock left this month.";

  return (
    <div className="dc-workspace">
      <header className="dc-workspace-header">
        <h1 id="lock-document-title">Lock a document</h1>
        <p>Protect a file with a password before you share it.</p>
      </header>
      <div className="dc-workspace-grid">
        <section className="dc-panel dc-lock-panel dc-lock-stack" aria-labelledby="lock-document-title">
          {result && (
            <div className="dc-lock-result dc-lock-stack">
              <div className="dc-lock-intro">
                <span className="dc-tool-icon"><CheckCircle2 size={21} aria-hidden /></span>
                <div className="min-w-0">
                  <h2 role="status">Locked file ready</h2>
                  <p className="[overflow-wrap:anywhere]">{result.name}</p>
                </div>
              </div>
              <div className="dc-lock-actions">
                <a ref={download} href={result.url} download={result.name} className="dc-button"><ArrowDownToLine size={16} aria-hidden /> Download locked file</a>
              </div>
            </div>
          )}

          {!userId && (
            <div className="dc-lock-stack">
              <div className="dc-lock-intro">
                <span className="dc-tool-icon"><LockKeyhole size={21} aria-hidden /></span>
                <div>
                  <h2>Sign in to lock a file</h2>
                  <p>Free accounts include one document lock per month.</p>
                </div>
              </div>
              <div className="dc-lock-actions">
                <Link to="/signin?next=lock" className="dc-button">Sign in</Link>
                <Link to="/signup?next=lock" className="dc-text-button dc-lock-secondary">Create an account</Link>
              </div>
            </div>
          )}

          {userId && billing.isPending && <p className="dc-lock-status" role="status">Checking your lock allowance…</p>}
          {userId && billing.isError && !billing.data && (
            <div className="dc-lock-stack">
              <LockError message={billing.error.message} />
              <div className="dc-lock-actions"><button type="button" onClick={() => void billing.refetch()} className="dc-text-button dc-lock-secondary">Try again</button></div>
            </div>
          )}
          <LockError message={error?.area === "job" ? error.message : ""} />
          {outOfLocks && !pendingFile && (
            <div className="dc-lock-stack">
              <div className="dc-lock-intro">
                <span className="dc-tool-icon"><LockKeyhole size={21} aria-hidden /></span>
                <div><h2>Monthly limit reached</h2><p>{allowance}</p></div>
              </div>
              <div className="dc-lock-actions"><Link to="/pricing" className="dc-text-button dc-lock-secondary">Compare plans for unlimited locks</Link></div>
            </div>
          )}

          {canLock && !pendingFile && (
            <form onSubmit={lockDocument} className="dc-lock-stack" noValidate>
              <div className="dc-lock-section">
                <h2 id="lock-file-label">Document</h2>
                <div
                  className="dc-lock-drop"
                  data-selected={Boolean(file)}
                  data-dragging={dragging}
                  aria-invalid={error?.area === "file"}
                  onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
                  onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    const dropped = event.dataTransfer.files[0];
                    if (!busy && dropped) chooseFile(dropped);
                  }}
                >
                  <span className="dc-tool-icon">{file ? <FileText size={20} aria-hidden /> : <Upload size={20} aria-hidden />}</span>
                  <div>
                    <strong>{file?.name ?? "Drop a file here"}</strong>
                    <small id="lock-file-help">{file ? (isPdf(file) ? "Download as a locked PDF" : "Download as a protected ZIP") : "PDF or other document · Up to 25 MB"}</small>
                  </div>
                  <input ref={picker} id="lock-file" type="file" hidden disabled={busy} aria-labelledby="lock-file-label" aria-describedby={error?.area === "file" ? "lock-file-help lock-file-error" : "lock-file-help"} onChange={(event) => {
                    if (event.currentTarget.files?.[0]) chooseFile(event.currentTarget.files[0]);
                    event.currentTarget.value = "";
                  }} />
                  <button type="button" className="dc-text-button dc-lock-secondary" disabled={busy} aria-describedby={error?.area === "file" ? "lock-file-help lock-file-error" : "lock-file-help"} onClick={() => picker.current?.click()}>{file ? "Replace file" : "Browse files"}</button>
                </div>
              </div>
              <LockError id="lock-file-error" message={error?.area === "file" ? error.message : ""} />
              {file && (
                <>
                  <fieldset className="dc-lock-fields dc-lock-fields-pair" disabled={busy}>
                    <div className="dc-lock-label">
                      <label htmlFor="lock-password">Password</label>
                      <span className="dc-lock-input-wrap">
                        <input id="lock-password" type={visible ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); setError(undefined); }} required className="dc-lock-input" aria-invalid={error?.area === "password"} aria-describedby={error?.area === "password" ? "lock-password-help lock-password-error" : "lock-password-help"} />
                        <button type="button" className="dc-lock-reveal" aria-label={visible ? "Hide passwords" : "Show passwords"} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
                      </span>
                    </div>
                    <label htmlFor="confirm-lock-password" className="dc-lock-label">
                      Confirm password
                      <input id="confirm-lock-password" type={visible ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setError(undefined); }} required className="dc-lock-input" aria-invalid={error?.area === "confirmation"} aria-describedby={error?.area === "confirmation" ? "lock-password-error" : undefined} />
                    </label>
                  </fieldset>
                  <p id="lock-password-help" className="dc-lock-hint">Use at least 8 characters. Keep the password so you can open the file later.</p>
                  <LockError id="lock-password-error" message={error?.area === "password" || error?.area === "confirmation" ? error.message : ""} />
                  <div className="dc-lock-actions">
                    <button type="submit" className="dc-button" disabled={busy}><LockKeyhole size={16} aria-hidden />{busy ? "Locking…" : "Lock document"}</button>
                  </div>
                </>
              )}
            </form>
          )}
          {busy && <p role="status" className="dc-lock-status"><LoaderCircle size={17} className="motion-safe:animate-spin" aria-hidden />{pendingFile ? "Confirming your lock allowance…" : "Encrypting your file on this device…"}</p>}
          {pendingFile && !busy && <div className="dc-lock-actions"><button type="button" className="dc-button" onClick={() => void confirmOutput(pendingFile)}>Retry download</button></div>}
        </section>
        <aside className="dc-panel dc-side-panel" aria-label="Protected file formats and allowance">
          <h2 className="flex items-center gap-2"><ShieldCheck size={17} aria-hidden /> Private on this device</h2>
          <p className="mt-2 text-sm leading-relaxed">Your file and password stay in this browser.</p>
          <dl>
            <div><dt>PDF</dt><dd>Locked PDF</dd></div>
            <div><dt>Other files</dt><dd>Protected ZIP</dd></div>
          </dl>
          {billing.data && !outOfLocks && <p className="dc-lock-note">{allowance}</p>}
          <Link to="/privacy">How DocReshape handles files</Link>
        </aside>
      </div>
    </div>
  );
}

