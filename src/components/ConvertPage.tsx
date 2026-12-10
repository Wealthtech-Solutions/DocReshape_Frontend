import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Check, FileText, Upload, X } from "lucide-react";
import { Link } from "react-router-dom";
import { downloadBlob, type ConversionResult } from "@/services/fileService";
import { useBillingAccount } from "@/services/billingService";
import { formatLabels, localConversions, privateSource, type LocalFormat } from "@/services/privateConversion";
import { useAppContext } from "@/contexts/AppContext";
import { PaidWorkspaceHeader, PaidWorkspaceTools } from "./PaidWorkspace";

const formats = (Object.keys(formatLabels) as LocalFormat[]).map((value) => ({ value, label: formatLabels[value] }));
const supportedConversions: Record<string, readonly string[]> = localConversions;
const acceptedExtensions = [...Object.keys(formatLabels), "markdown", "text"].map((extension) => "." + extension).join(",");

function detectFormat(file: File) {
  return formats.find(({ value }) => value === privateSource(file.name));
}

type ConversionState = { stage: "converting" }
  | { stage: "idle" }
  | { stage: "failed"; message: string }
  | { stage: "ready"; result: ConversionResult };

interface ConvertPageProps {
  onConvert: (
    file: File,
    fromFormat: string,
    toFormat: string,
    requestId: string,
    pdfWordOutput?: "editable" | "images",
  ) => Promise<ConversionResult>;
  onSave: (result: ConversionResult) => Promise<void>;
  onOpenHistory: (result: ConversionResult) => void;
  historyUnlocked: boolean;
}

export const ConvertPage: React.FC<ConvertPageProps> = ({ onConvert, onSave, onOpenHistory, historyUnlocked }) => {
  const [selection, setSelection] = useState<{ file: File; format: (typeof formats)[number] } | null>(null);
  const file = selection?.file;
  const fromFormat = selection?.format.value ?? "";
  const [toFormat, setToFormat] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [wordOutput, setWordOutput] = useState<"editable" | "images">();
  const [conversion, setConversion] = useState<ConversionState>({ stage: "idle" });
  const [saving, setSaving] = useState(false);
  const { user } = useAppContext();
  const billing = useBillingAccount(user?._id ?? user?.id);
  const paidAccount = billing.data && billing.data.plan.id !== "free" ? billing.data : undefined;
  const conversionRequestId = useRef<string>();
  const filePicker = useRef<HTMLInputElement>(null);
  const outputPicker = useRef<HTMLSelectElement>(null);
  const downloadButton = useRef<HTMLButtonElement>(null);
  const converting = conversion.stage === "converting";

  const availableOutputs = formats.filter((format) => supportedConversions[fromFormat]?.includes(format.value));

  const pdfToWord = fromFormat === "pdf" && toFormat === "docx";
  const editableWord = billing.data?.plan.editableWord === true;
  const wordMode = editableWord ? wordOutput ?? "editable" : "images";

  useEffect(() => {
    if (file) outputPicker.current?.focus({ preventScroll: true });
  }, [file]);

  useEffect(() => {
    if (conversion.stage === "ready") downloadButton.current?.focus({ preventScroll: true });
  }, [conversion.stage]);

  const clearFile = () => {
    conversionRequestId.current = undefined;
    setSelection(null);
    setToFormat("");
    setWordOutput(undefined);
    setConversion({ stage: "idle" });
  };

  const chooseFile = (file: File) => {
    conversionRequestId.current = undefined;
    const format = detectFormat(file);
    if (!file.size || !format) {
      clearFile();
      setConversion({
        stage: "failed",
        message: file.size
          ? "This file type isn’t supported. Choose a file with a supported extension."
          : "This file is empty. Choose a file with content.",
      });
      return;
    }

    if (!supportedConversions[format.value]?.includes(toFormat)) setToFormat("");
    if (format.value !== fromFormat) setWordOutput(undefined);
    setSelection({ file, format });
    setConversion({ stage: "idle" });
  };

  const handleDrag = (event: React.DragEvent) => {
    event.preventDefault();
    setDragActive(!converting && event.type !== "dragleave");
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragActive(false);
    const selected = event.dataTransfer.files[0];
    if (!converting && selected) chooseFile(selected);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected) chooseFile(selected);
    event.target.value = "";
  };

  const handleConvert = async () => {
    if (!file || converting || !canSubmit || !supportedConversions[fromFormat]?.includes(toFormat)) return;
    setConversion({ stage: "converting" });
    const requestId = conversionRequestId.current ?? Array.from(
      crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    conversionRequestId.current = requestId;
    try {
      const result = await onConvert(file, fromFormat, toFormat, requestId, pdfToWord ? wordMode : undefined);
      setConversion({ stage: "ready", result });
    } catch (error) {
      setConversion({
        stage: "failed",
        message: error instanceof Error ? error.message : "Could not convert the file. Please try again.",
      });
    }
  };

  const canSubmit = Boolean(toFormat && billing.data && (billing.data.remaining > 0 ||
    (conversion.stage === "failed" && conversionRequestId.current)));

  const retrySave = async (result: ConversionResult) => {
    setSaving(true);
    try {
      await onSave(result);
      setConversion({ stage: "ready", result: { ...result, historySaved: true, historyError: undefined } });
    } catch (error) {
      setConversion({ stage: "ready", result: { ...result, historyError: error instanceof Error ? error.message : "Couldn’t sync your encrypted file." } });
    } finally {
      setSaving(false);
    }
  };

  const primaryButton = "dc-convert-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors";

  return (
    <div className="dc-workspace">
      {paidAccount ? <PaidWorkspaceHeader account={paidAccount} title="Convert a file" description="Choose a file and the output format you need." /> : <header className="dc-workspace-header">
        <h1>Convert a file</h1>
        <p>Choose a file and a format. Conversion runs on this device.</p>
      </header>}
      <div className="dc-workspace-grid">
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className="dc-panel dc-convert-surface p-4 transition-colors sm:p-5"
          data-dragging={dragActive}
          data-upload-surface
        >
          <input
            ref={filePicker}
            type="file"
            disabled={converting}
            accept={acceptedExtensions}
            onChange={handleFileChange}
            className="hidden"
          />

          {!selection && (
            <div className="dc-convert-drop flex min-h-56 flex-col items-center justify-center rounded-md border border-dashed p-5 text-center sm:p-9">
              <span className="dc-convert-icon mb-4 grid h-12 w-12 place-items-center rounded-md">
                <Upload size={23} strokeWidth={1.75} aria-hidden />
              </span>
              <h2 className="text-lg font-semibold tracking-tight text-[#17203A]">Drop a file here</h2>
              <p className="mb-4 mt-1 text-sm text-[#546078]">PDF, Word, Excel, and text formats</p>
              <button type="button" className={primaryButton} onClick={() => filePicker.current?.click()}>
                Browse files
              </button>
            </div>
          )}

          {selection && conversion.stage !== "ready" && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DCE1EC] bg-[#F6F7FB] px-3 py-3 sm:px-4">
              <span className="dc-convert-icon grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                <FileText size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#17203A] [overflow-wrap:anywhere]">{selection.file.name}</p>
                <p className="mt-0.5 text-xs text-[#546078]">{selection.format.label}</p>
              </div>
              {!converting && (
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <button type="button" className="min-h-11 rounded-md px-2 text-sm font-semibold text-[#2544C7] hover:bg-[#EAEEFF]" onClick={() => filePicker.current?.click()}>
                    Change file
                  </button>
                  <button type="button" onClick={clearFile} aria-label="Remove file" className="grid h-11 w-11 place-items-center rounded-md text-[#546078] hover:bg-[#EAEEFF]">
                    <X size={17} aria-hidden />
                  </button>
                </div>
              )}
            </div>
          )}

          {selection && !converting && conversion.stage !== "ready" && (
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="to-format" className="mb-1.5 block text-sm font-semibold text-[#17203A]">Convert to</label>
                <select
                  ref={outputPicker}
                  id="to-format"
                  value={toFormat}
                  onChange={(event) => {
                    conversionRequestId.current = undefined;
                    setToFormat(event.target.value);
                    setWordOutput(undefined);
                    setConversion({ stage: "idle" });
                  }}
                  className="min-h-11 w-full min-w-0 rounded-lg border border-[#CDD5E8] bg-white px-3 py-2 text-[#17203A] focus:border-[#2544C7] focus:outline-none focus:ring-2 focus:ring-[#CBD5FF]"
                >
                  <option value="">Select an output format</option>
                  {availableOutputs.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              {pdfToWord && (
                <fieldset className="min-w-0">
                  <legend className="text-sm font-semibold">Word output</legend>
                  {editableWord ? <div className="flex flex-wrap gap-4 text-sm">
                    {(["editable", "images"] as const).map((option) => <label key={option} className="flex min-h-10 items-center gap-2">
                      <input type="radio" name="word-output" value={option} checked={wordMode === option} onChange={() => { conversionRequestId.current = undefined; setWordOutput(option); }} />
                      {option === "editable" ? "Editable text" : "Page images"}
                    </label>)}
                  </div> : <p className="mt-1 text-sm text-[#546078]">Your Word file will contain page images. <Link to="/pricing" className="font-semibold underline">See plans for editable text</Link></p>}
                  {wordMode === "editable" && <p className="text-sm text-[#546078]">Requires selectable text in the PDF.</p>}
                </fieldset>
              )}
              {fromFormat === "docx" && toFormat === "pdf" && <p className="text-sm text-[#546078]">Creates a text-only PDF.</p>}
              {conversion.stage === "failed" && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{conversion.message}</p>
              )}

              <button type="button" onClick={() => void handleConvert()} disabled={!canSubmit} className={primaryButton + " w-full sm:w-auto"}>
                {conversion.stage === "failed" ? "Retry conversion" : "Convert document"}
                <ArrowRight size={16} aria-hidden />
              </button>
            </div>
          )}

          {!selection && conversion.stage === "failed" && (
            <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{conversion.message}</p>
          )}

          {conversion.stage === "converting" && (
            <p className="mt-5 flex items-center gap-2 text-sm font-medium" role="status">
              <span aria-hidden className="h-4 w-4 rounded-full border-2 border-[#B9C7FF] border-t-[#2544C7] motion-safe:animate-spin" />
              Converting on this device…
            </p>
          )}

          {conversion.stage === "ready" && (
            <section className="dc-convert-result space-y-4 rounded-xl border p-4 sm:p-6" aria-label="Conversion result">
              <div className="flex items-start gap-3">
                <span className="dc-convert-icon grid h-10 w-10 shrink-0 place-items-center rounded-full">
                  <Check size={20} aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-semibold tracking-tight text-[#17203A]" role="status">Ready to download</p>
                  <p className="mt-1 text-sm text-[#546078] [overflow-wrap:anywhere]">{conversion.result.name}</p>
                </div>
              </div>
              {conversion.result.historySaved ? <p className="text-sm text-[#546078]">Saved to encrypted history.</p> : (
                <div className="text-sm text-[#546078]">
                  {conversion.result.historyError && <p role="status">{conversion.result.historyError}</p>}
                  <button type="button" className="min-h-11 font-semibold underline" disabled={saving}
                    onClick={() => historyUnlocked && !conversion.result.historyError
                      ? void retrySave(conversion.result) : onOpenHistory(conversion.result)}>
                    {saving ? "Saving…" : "Save to History"}
                  </button>
                </div>
              )}
              {conversion.result.conversion.pageImages && (
                <p className="text-sm text-[#546078]">This Word file contains page images. <Link to="/pricing" className="font-semibold underline">See plans for editable text</Link></p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  ref={downloadButton}
                  type="button"
                  onClick={() => downloadBlob(conversion.result.file, conversion.result.name)}
                  className={primaryButton + " w-full sm:w-auto"}
                >
                  <ArrowDownToLine size={16} aria-hidden />
                  {"Download " + conversion.result.conversion.toFormat.toUpperCase()}
                </button>
                <button type="button" disabled={saving} onClick={() => filePicker.current?.click()} className="min-h-11 text-sm font-semibold text-[#2544C7] underline underline-offset-4">
                  Convert another file
                </button>
                <Link to="/history" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#2544C7] underline underline-offset-4">View history</Link>
              </div>
            </section>
          )}
        </div>
        {paidAccount ? <PaidWorkspaceTools account={paidAccount} /> : <aside className="dc-panel dc-side-panel" aria-label="Conversion allowance">
          <h2>Your allowance</h2>
          {billing.data ? (
            <>
              <dl>
                <div><dt>Plan</dt><dd>{billing.data.plan.name}</dd></div>
                <div><dt>Conversions left</dt><dd>{billing.data.remaining}</dd></div>
                <div><dt>Max file size</dt><dd>{billing.data.plan.uploadMb} MB</dd></div>
              </dl>
              <Link to={billing.data.plan.id === "free" ? "/pricing" : "/profile#billing"}>
                {billing.data.plan.id === "free" ? "Compare plans" : "View usage"}
              </Link>
            </>
          ) : billing.isError ? <button className="dc-text-button mt-2 text-[#2544C7]" onClick={() => void billing.refetch()}>Retry allowance check</button> : <p className="mt-2 text-sm">Checking your allowance…</p>}
        </aside>}
      </div>
    </div>
  );
};
