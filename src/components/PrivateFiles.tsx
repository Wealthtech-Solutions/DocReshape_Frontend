import { useEffect, useState } from "react";
import { ArrowDownToLine, LockKeyhole, RefreshCw } from "lucide-react";
import { privateDetails, type PrivateDetails } from "@/services/privateConversion";
import { privateVault, type VaultState } from "@/services/privateVault";
import { unseal, unsealDetails } from "@/services/vaultCrypto";
import { LockError } from "./LockError";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Row = { id: string; details?: PrivateDetails };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const mb = (bytes: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(bytes / (1024 * 1024));

export function PrivateFiles({ userId, vaultKey, vault, limits, refresh, onLock, onChangePassphrase, remembered }: {
  userId: string;
  vaultKey: CryptoKey;
  vault: NonNullable<VaultState["vault"]>;
  limits: VaultState["limits"];
  refresh: () => Promise<void>;
  onLock: () => void;
  remembered?: boolean;
  onChangePassphrase: () => void;
}) {
  const [rows, setRows] = useState<Row[]>();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Row>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("");
  const formats = [...new Set(rows?.flatMap((row) => row.details ? [row.details.format] : []) ?? [])].sort();
  const filtered = rows?.filter((row) => (!search || row.details?.name.toLowerCase().includes(search.toLowerCase())) && (!format || row.details?.format === format));

  useEffect(() => {
    let active = true;
    void Promise.all(vault.entries.map(async ({ id, details }) => {
      try { return { id, details: privateDetails(await unsealDetails(vaultKey, details, `${userId}|${id}|details`)) }; }
      catch { return { id }; }
    })).then((items) => { if (active) setRows(items.sort((a, b) => Date.parse(b.details?.convertedAt ?? "0") - Date.parse(a.details?.convertedAt ?? "0"))); });
    return () => { active = false; };
  }, [userId, vaultKey, vault.entries]);

  async function run(job: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    setError("");
    try { await job(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  function download(id: string, details: PrivateDetails) {
    void run(async () => {
      const encrypted = await privateVault.file(id);
      const content = await unseal(vaultKey, encrypted, `${userId}|${id}|file`);
      const url = URL.createObjectURL(new Blob([content], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = details.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function deleteSaved() {
    if (!removing) return;
    const id = removing.id;
    void run(async () => {
      await privateVault.deleteFile(id, vault.password.salt);
      setRemoving(undefined);
      await refresh();
      setStatus("Removed from private history.");
    });
  }

  return (
    <div className="min-w-0 space-y-4">
      <section className="dc-panel p-5 sm:p-6" aria-labelledby="private-history-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="private-history-title" className="text-xl font-semibold">Saved files</h2>
          <div className="flex flex-wrap items-center gap-x-3">
            <button type="button" className="dc-text-button" disabled={busy} onClick={() => void run(refresh)}><RefreshCw size={15} aria-hidden /> Refresh</button>
            <button type="button" className="dc-text-button text-[#2544C7]" disabled={busy} onClick={onChangePassphrase}>Change vault passphrase</button>
            <button type="button" className="dc-text-button" disabled={busy} onClick={onLock}><LockKeyhole size={15} aria-hidden /> {remembered ? "Lock History and remove saved access" : "Lock vault"}</button>
          </div>
        </div>
        <p className="mt-1 text-sm text-[#546078]">{vault.entries.length} of {limits.files} files · {mb(vault.bytes)} of {mb(limits.totalBytes)} MB</p>
        {!removing && error && <div className="mt-3"><LockError message={error} /></div>}
        {status && !error && <p role="status" className="mt-2 text-sm">{status}</p>}
        {!!rows?.length && <div className="mt-3 flex flex-wrap gap-2">
          <input type="search" aria-label="Search encrypted files" className="dc-lock-input flex-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search files" />
          <select aria-label="Filter by output format" className="rounded-md border border-[#CDD5E8] px-2" value={format} onChange={(event) => setFormat(event.target.value)}><option value="">All formats</option>{formats.map((option) => <option key={option} value={option}>{option.toUpperCase()}</option>)}</select>
        </div>}
        {filtered === undefined ? <p role="status" className="mt-3 text-sm">Reading your encrypted history…</p> : filtered.length === 0 ? (
          <p className="mt-4 text-sm text-[#546078]">{search || format ? "No files match your filters." : "Saved conversions will appear here."}</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#DCE1EC]">
            {filtered.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-semibold">{row.details?.name ?? "Unreadable private file"}</p>
                  {row.details && <time className="text-sm text-[#546078]" dateTime={row.details.convertedAt}>{dateFormat.format(new Date(row.details.convertedAt))}</time>}
                </div>
                <div className="flex flex-wrap gap-x-3">
                  {row.details && <button type="button" className="dc-text-button text-[#2544C7]" disabled={busy} onClick={() => row.details && download(row.id, row.details)}><ArrowDownToLine size={16} aria-hidden /> Download</button>}
                  <button type="button" className="dc-text-button text-red-800" disabled={busy} onClick={() => { setError(""); setRemoving(row); }}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <AlertDialog open={Boolean(removing)} onOpenChange={(open) => { if (!open && !busy) setRemoving(undefined); }}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete this private file?</AlertDialogTitle>
          <AlertDialogDescription>{removing?.details?.name ?? "This file"} will be removed from your synced history.</AlertDialogDescription>
          {removing && <LockError message={error} />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); deleteSaved(); }}>{busy ? "Deleting…" : "Delete private file"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
