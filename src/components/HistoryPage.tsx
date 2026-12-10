import { ArrowRight, FileText, Search } from "lucide-react";
import { Link } from "react-router-dom";
import React, { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ConversionService, historyQueryKey } from '@/services/fileService';
import { ConversionHistory } from '../types';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface HistoryPageProps {
  userId: string;
  onMove: (item: ConversionHistory) => Promise<void>;
  onDeleteConversion: (item: ConversionHistory) => Promise<void>;
  onDownload: (item: ConversionHistory) => Promise<void>;
}

const formats = ["pdf", "docx", "doc", "xlsx", "xls", "html", "txt", "csv", "json", "md"];
const conversionDateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function historyTimestamp(item: ConversionHistory) {
  const completedTime = item.status === "completed" && item.convertedAt ? Date.parse(item.convertedAt) : NaN;
  const timestamp = Number.isFinite(completedTime) ? completedTime : Date.parse(item.createdAt);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ userId, onMove, onDeleteConversion, onDownload }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [search, setSearch] = useState("");
  const [filterFormat, setFilterFormat] = useState("");
  const [downloading, setDownloading] = useState<string>();
  const [pendingDelete, setPendingDelete] = useState<ConversionHistory>();
  const [moving, setMoving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchTerm.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const history = useInfiniteQuery({
    queryKey: [...historyQueryKey(userId), search, filterFormat],
    queryFn: ({ pageParam, signal }) => ConversionService.getUserConversions({
      cursor: pageParam ?? undefined, search, format: filterFormat, signal,
    }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 30_000,
    retry: false,
  });

  const historyById = new Map([
    ...(history.data?.pages.flatMap((page) => page.items) ?? []),
  ].map((item) => [item._id, item] as const));
  const normalizedSearch = search.toLowerCase();
  const filteredHistory = Array.from(historyById.values())
    .filter((item) => item.fileName.toLowerCase().includes(normalizedSearch) &&
      (!filterFormat || item.toFormat === filterFormat))
    .map((item) => ({ item, timestamp: historyTimestamp(item) }))
    .sort((a, b) => (b.timestamp ?? Number.MIN_SAFE_INTEGER) - (a.timestamp ?? Number.MIN_SAFE_INTEGER));

  const download = async (item: ConversionHistory) => {
    setDownloading(item._id);
    try {
      await onDownload(item);
    } finally {
      setDownloading(undefined);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await (moving ? onMove : onDeleteConversion)(pendingDelete);
      setPendingDelete(undefined);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not finish this action. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-emerald-800 bg-emerald-50';
      case 'processing': return 'text-amber-900 bg-amber-50';
      case 'failed': return 'text-red-800 bg-red-50';
      default: return 'text-gray-500 bg-gray-100';
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] py-8 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="dc-workspace-header !mb-0">
            <h1 ref={heading} tabIndex={-1}>Older conversions</h1>
            <p>These files were saved before encrypted history. Move them to your vault to encrypt them.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/history" className="dc-text-button text-[#2544C7]">Encrypted history</Link>
            <Link to="/convert" className="dc-button">New conversion <ArrowRight size={17} aria-hidden /></Link>
          </div>
        </header>

        <div className="dc-panel mb-3 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <div className="relative min-w-0 flex-1">
              <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#546078]" />
              <input type="search" maxLength={120} aria-label="Search files" placeholder="Search files..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="min-h-11 w-full min-w-0 py-2 pl-9 pr-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#B9C7FF]" />
            </div>
            <select aria-label="Filter by output format" value={filterFormat} onChange={(e) => setFilterFormat(e.target.value)} className="min-h-11 w-full px-4 py-2 sm:w-auto border border-gray-300 rounded-md focus:ring-2 focus:ring-[#B9C7FF]">
              <option value="">All formats</option>
              {formats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          {history.isPending && <p role="status" className="text-gray-700">Loading history…</p>}
          {history.isError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <p>{history.error.message}</p>
              <button type="button" className="mt-2 min-h-11 font-semibold underline" onClick={() => void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch())}>Try again</button>
            </div>
          )}
          {filteredHistory.length === 0 && !history.isPending && !history.isError ? (
            <div className="dc-panel p-7 text-center sm:p-12">
              <p className="text-gray-500">{search || filterFormat ? "No conversions match your filters." : "Your completed conversions will appear here."}</p>
            </div>
          ) : (
            filteredHistory.map(({ item, timestamp }) => (
              <div key={item._id} className="dc-panel p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
                    <span className="dc-tool-icon shrink-0"><FileText size={20} aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-[#17203A] [overflow-wrap:anywhere]">{item.fileName}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500">
                        <span>{item.fromFormat.toUpperCase()} → {item.toFormat.toUpperCase()}</span>
                        {timestamp !== undefined && (
                          <>
                            <span aria-hidden="true">•</span>
                            <time dateTime={new Date(timestamp).toISOString()}>
                              {conversionDateTime.format(timestamp)}
                            </time>
                          </>
                        )}
                        <span aria-hidden="true">•</span>
                        <span>{(item.size / 1024).toFixed(2)} KB</span>
                      </div>
                      {item.pageImages && <p className="mt-1 text-sm text-[#546078]">Word export with page images. Editable export is available on Pro and Enterprise.</p>}
                      {item.recognizedScans && <p className="mt-1 text-sm text-[#546078]">Includes text recognized from scanned pages.</p>}
                      {item.formattingFallback && <p className="mt-1 text-sm text-[#5C451B]">Saved as text only.</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:shrink-0">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(item.status)}`}>
                      {item.status}
                    </span>
                    {item.status === 'completed' && (
                      <button
                        onClick={() => void download(item)} disabled={Boolean(downloading)}
                        className="min-h-11 px-3 py-2 sm:px-4 bg-[#B9C7FF] text-[#17203A] rounded-md hover:bg-[#ABBBFF] transition">
                        {downloading === item._id ? "Downloading…" : "Download"}
                      </button>
                    )}

                    {item.status === "completed" && <button type="button" className="dc-text-button dc-lock-secondary" disabled={deleting} onClick={(event) => {
                      deleteTrigger.current = event.currentTarget;
                      setDeleteError("");
                      setMoving(true);
                      setPendingDelete(item);
                    }}>Move to vault</button>}
                    <button
                      type="button"
                      onClick={(event) => {
                        deleteTrigger.current = event.currentTarget;
                        setDeleteError("");
                        setMoving(false);
                        setPendingDelete(item);
                      }}
                      disabled={item.status === "processing" || deleting}
                      className="min-h-11 px-3 py-2 sm:px-4 bg-[#d77272] text-[#17203A] rounded-md hover:bg-[#c66267] transition"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
          {history.hasNextPage && !history.isFetchNextPageError && (
            <button type="button" disabled={history.isFetching} onClick={() => void history.fetchNextPage()} className="min-h-11 rounded-md border border-[#96A881] bg-white px-4 font-semibold text-[#2544C7] disabled:opacity-60">
              {history.isFetchingNextPage ? "Loading more…" : "Load more"}
            </button>
          )}
        </div>
      </div>
      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(open) => {
        if (!open && !deleting) setPendingDelete(undefined);
      }}>
        <AlertDialogContent
          className="w-[calc(100%-2rem)] rounded-lg"
          onEscapeKeyDown={(event) => { if (deleting) event.preventDefault(); }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = deleteTrigger.current;
            if (trigger?.isConnected) trigger.focus();
            else heading.current?.focus();
          }}
        >
          <div className="space-y-2">
            <AlertDialogTitle className="text-foreground">{moving ? "Move this file to encrypted history?" : "Delete this conversion?"}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              <strong className="text-foreground">{pendingDelete?.fileName}</strong> {moving ? "will be encrypted on this device. The older copy is removed once the encrypted copy has been verified." : "will be removed from your conversion history. This action can’t be undone."}
            </AlertDialogDescription>
          </div>
          {deleteError && <p role="alert" className="text-sm text-red-700">{deleteError}</p>}
          <AlertDialogFooter className="mt-0">
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => { event.preventDefault(); void confirmDelete(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {moving ? (deleting ? "Moving…" : "Move to vault") : (deleting ? "Deleting…" : "Delete conversion")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
