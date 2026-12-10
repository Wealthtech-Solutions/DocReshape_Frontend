import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, LogOut } from "lucide-react";
import { useQueryClient } from '@tanstack/react-query';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Navigation } from './Navigation';
import { Footer } from './Footer';
import { HomePage } from './HomePage';
import LoadingPage from './LoadingPage';
import NotFound from '../pages/NotFound';
import type { ConversionHistory } from '../types';
import { authAPI } from '../services/authService';
import { ConversionService, historyQueryKey, type ConversionResult } from '@/services/fileService';
import { toast } from '@/components/ui/use-toast';
import { toast as notify } from '@/components/ui/sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { LockError } from "./LockError";
import { billingAccountKey, billingService, useBillingAccount } from '@/services/billingService';
import { privateConvert, localConversions, privateSource, type LocalFormat } from '@/services/privateConversion';
import { saveVaultResult } from '@/services/vaultCrypto';
import type { VaultUnlock } from '@/services/rememberedVault';
import { authReturnTo, signupVerificationPath } from '@/services/authReturn';
import { useAppContext } from '../contexts/AppContext';
const SignUpPage = lazy(() => import("./SignUpPage"));
const VerifyEmailPage = lazy(() => import("./VerifyEmailPage"));
const SignInPage = lazy(() => import("./SignInPage"));
const ForgotPasswordPage = lazy(() => import("./ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./ResetPasswordPage"));
const SocialAuthComplete = lazy(() => import("./SocialAuthComplete"));
const ConvertPage = lazy(() => import("./ConvertPage").then((module) => ({ default: module.ConvertPage })));
const HistoryPage = lazy(() => import("./HistoryPage").then((module) => ({ default: module.HistoryPage })));
const ProfilePage = lazy(() => import("./ProfilePage").then((module) => ({ default: module.ProfilePage })));
const BillingReturn = lazy(() => import("./BillingReturn"));
const LockDocumentPage = lazy(() => import("./LockDocumentPage"));
const PrivateConversionPage = lazy(() => import("./PrivateConversionPage"));
const PrivacyPage = lazy(() => import("./LegalPages").then((module) => ({ default: module.PrivacyPage })));
const TermsPage = lazy(() => import("./LegalPages").then((module) => ({ default: module.TermsPage })));
const PricingPage = lazy(() => import("./PricingPage").then((module) => ({ default: module.PricingPage })));
const AdminPage = lazy(() => import("./AdminPage"));
const SupportPage = lazy(() => import("./SupportPage"));


const AppLayout: React.FC = () => {
  const { user, setUser, setIsAuthenticated, isAuthenticated, reloading, fetchUser } = useAppContext();
const [vault, setVault] = useState<{ userId: string; token: string; unlock: VaultUnlock }>();
const [pendingFile, setPendingFile] = useState<{ userId: string; token: string; result: ConversionResult }>();
const unconfirmedConversion = useRef<{ userId: string; token: string; result: ConversionResult }>();
const signingOut = useRef(false);
const logoutTrigger = useRef<HTMLButtonElement | null>(null);
const mainContent = useRef<HTMLElement>(null);
const [logoutToken, setLogoutToken] = useState<string>();
const [logoutPending, setLogoutPending] = useState(false);
const [logoutError, setLogoutError] = useState("");
const userId = user?._id ?? user?.id;
const queryClient = useQueryClient();


const navigate = useNavigate();
const { pathname, search } = useLocation();
const nextPage = "/" + (authReturnTo(new URLSearchParams(search).get("next")) ?? "convert");
const authScreen = /^\/(signin|signup|verify-email|forgot-password|reset-password|oauth\/complete)\/*$/i.test(pathname);
const adminScreen = Boolean(isAuthenticated && userId && user?.adminAccess && /^\/admin(?:\/|$)/i.test(pathname));
const billingAccount = useBillingAccount(isAuthenticated && !authScreen && !adminScreen ? userId : undefined);
const plan = billingAccount.data?.plan.id;
const paidPlan = plan === "pro" || plan === "enterprise" ? plan : undefined;
const workspaceTier = /^\/(convert|profile|history|lock)(?:\/|$)/i.test(pathname) ? paidPlan : undefined;
const currentToken = localStorage.getItem("token");
useEffect(() => {
  unconfirmedConversion.current = undefined;
}, [currentToken, pathname, userId]);
const vaultUnlock = vault && vault.userId === userId && vault.token === currentToken && isAuthenticated ? vault.unlock : undefined;
const pending = pendingFile && pendingFile.userId === userId && pendingFile.token === currentToken && isAuthenticated ? pendingFile : undefined;
const setVaultUnlock = useCallback((unlock?: VaultUnlock) => {
  setVault(unlock && userId && currentToken && localStorage.getItem("token") === currentToken
    ? { userId, token: currentToken, unlock } : undefined);
}, [userId, currentToken]);
useEffect(() => {
  const clear = (event: StorageEvent) => {
    if (event.key === "token" || event.key === null) {
      setVault(undefined);
      setPendingFile(undefined);
      unconfirmedConversion.current = undefined;
      if (!signingOut.current) setLogoutToken(undefined);
    }
  };
  window.addEventListener("storage", clear);
  return () => window.removeEventListener("storage", clear);
}, []);

const handleSignIn = async (email: string, password: string) => {
  const { user, verification, challengeId, ownerSetup } = await authAPI.signin({ email, password });
  if (verification) {
    navigate(signupVerificationPath(challengeId, ownerSetup, search), { state: { delivery: verification } });
    return;
  }
  setUser(user);
  setIsAuthenticated(true);
  navigate(nextPage);
  toast({ title: "Signed in", variant: "success" });
};

const handleLogout = async () => {
  if (signingOut.current || !logoutToken) return;
  if (localStorage.getItem("token") !== logoutToken) {
    setLogoutToken(undefined);
    return;
  }
  signingOut.current = true;
  setLogoutPending(true);
  setLogoutError("");
  try {
    await authAPI.logout(logoutToken);
    setLogoutToken(undefined);
    if (localStorage.getItem("token")) {
      void fetchUser();
      return;
    }
    setUser(null);
    setIsAuthenticated(false);
    setVault(undefined);
    setPendingFile(undefined);
    unconfirmedConversion.current = undefined;
    if (userId) {
      queryClient.removeQueries({ queryKey: historyQueryKey(userId) });
      queryClient.removeQueries({ queryKey: billingAccountKey(userId) });
      queryClient.removeQueries({ queryKey: ["private-vault", userId] });
    }
    navigate('/');
    notify.success("Signed out", { duration: 4000 });
  } catch (error) {
    if (localStorage.getItem("token") === logoutToken) {
      setLogoutError(error instanceof Error ? error.message : "Couldn’t sign out. Try again.");
    } else {
      setLogoutToken(undefined);
    }
  } finally {
    signingOut.current = false;
    setLogoutPending(false);
  }
};

const confirmLogout = (trigger: HTMLButtonElement | null) => {
  const token = localStorage.getItem("token");
  if (signingOut.current || !token) return false;
  logoutTrigger.current = trigger;
  setLogoutError("");
  setLogoutToken(token);
  return true;
};

const saveResult = async (result: ConversionResult) => {
  if (!userId || !vaultUnlock) throw new Error("Unlock encrypted history to save this file.");
  const { conversion, file, name } = result;
  await saveVaultResult(userId, vaultUnlock.key, conversion._id, {
    name, format: conversion.toFormat, convertedAt: conversion.convertedAt ?? conversion.createdAt,
  }, file, false, vaultUnlock);
  void queryClient.invalidateQueries({ queryKey: ["private-vault", userId] });
};

const openHistoryForFile = (result: ConversionResult) => {
  if (!userId || !currentToken || localStorage.getItem("token") !== currentToken) return;
  setPendingFile({ userId, token: currentToken, result });
  navigate("/history");
};

const savePendingFile = async () => {
  if (!pending) return;
  await saveResult(pending.result);
  setPendingFile((current) => current === pending ? undefined : current);
};

const handleConvert = async (
  file: File,
  fromFormat: string,
  toFormat: string,
  requestId: string,
  pdfWordOutput?: "editable" | "images",
): Promise<ConversionResult> => {
  if (!isAuthenticated || !userId) throw new Error("Sign in to convert this file.");
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Sign in to convert this file.");
  const source = privateSource(file.name);
  if (!source || !localConversions[source].some((format) => format === toFormat)) throw new Error("Choose a supported output format.");
  const saved = unconfirmedConversion.current;
  let result = saved?.userId === userId && saved.token === token && saved.result.conversion._id === requestId ? saved.result : undefined;
  if (!result) {
    unconfirmedConversion.current = undefined;
    const account = await queryClient.fetchQuery({ queryKey: billingAccountKey(userId), queryFn: ({ signal }) => billingService.account(signal), staleTime: 30_000 });
    if (account.remaining <= 0) throw new Error("You’ve used your conversion allowance for this period.");
    const output = await privateConvert(file, account.plan.uploadMb * 1024 * 1024, toFormat as LocalFormat, account.plan.editableWord && pdfWordOutput !== "images");
    const now = new Date().toISOString();
    result = { file: output.file, name: output.name, conversion: {
      _id: requestId, fileName: file.name, fromFormat, toFormat, size: output.file.size,
      status: "completed", createdAt: now, convertedAt: now, downloadUrl: "", pageImages: output.pageImages,
    } };
  }
  if (localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in and try again.");
  const attempted = { userId, token, result };
  unconfirmedConversion.current = attempted;
  await billingService.completeConversion(requestId);
  if (unconfirmedConversion.current === attempted) unconfirmedConversion.current = undefined;
  if (localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in and try again.");
  void queryClient.invalidateQueries({ queryKey: billingAccountKey(userId) });
  if (vaultUnlock) {
    try {
      await saveResult(result);
      result.historySaved = true;
    } catch (error) {
      result.historyError = error instanceof Error ? error.message : "The encrypted copy couldn’t sync.";
    }
  }
  return result;
};

const handleDeleteConversion = async (item: ConversionHistory) => {
  await ConversionService.deleteConversion(item._id);
  if (userId) await queryClient.invalidateQueries({ queryKey: historyQueryKey(userId) });
  toast({ title: "Conversion deleted", variant: "success" });
};

const moveOlderConversion = async (item: ConversionHistory) => {
  if (!userId || !vaultUnlock) throw new Error("Unlock encrypted history before moving an older file.");
  const token = localStorage.getItem("token");
  if (!/^[a-f0-9]{24}$/.test(item._id)) throw new Error("Invalid conversion ID.");
  const file = await ConversionService.getConvertedFile(item._id);
  if (localStorage.getItem("token") !== token) throw new Error("Your session changed. Sign in and try again.");
  const name = item.fileName.replace(/\.[^.]+$/, "").slice(0, 200) + "_converted." + item.toFormat;
  await saveVaultResult(userId, vaultUnlock.key, "1e9ac001" + item._id, {
    name, format: item.toFormat, convertedAt: item.convertedAt ?? item.createdAt,
  }, file, true, vaultUnlock);
  if (localStorage.getItem("token") !== token) throw new Error("Your session changed. The older file was kept.");
  await ConversionService.deleteConversion(item._id);
  await queryClient.invalidateQueries({ queryKey: historyQueryKey(userId) });
  void queryClient.invalidateQueries({ queryKey: ["private-vault", userId] });
  toast({ title: "File moved to encrypted history", variant: "success" });
};

const handleDownload = async (conversion: ConversionHistory) => {
  try {
    const base = conversion.fileName.replace(/\.[^.]+$/, "");
    await ConversionService.downloadConvertedFile(conversion._id, base + "_converted." + conversion.toFormat);
  } catch {
    toast({ title: "Could not download file", description: "Check your connection or try downloading again.", variant: "destructive" });
  }
};

const handleUpdateProfile = async (updates: { name: string; email: string; country: string }) => {
  try {
    const { user: updatedUser } = await authAPI.updateUser(updates);
    setUser(updatedUser);
    toast({ title: "Profile updated", variant: "success" });
    return true;
  } catch (error) {
    toast({ title: "Could not update profile", description: error.message, variant: "destructive" });
    return false;
  }
};

  if (reloading) {
    return <LoadingPage />;
  }

  return (
    <div className="dc-site min-h-screen flex flex-col" data-workspace-tier={workspaceTier}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      {!authScreen && !adminScreen && <Navigation isAuthenticated={isAuthenticated} canAdmin={Boolean(user?.adminAccess)} plan={paidPlan} onLogout={confirmLogout} />}
      <main id="main-content" ref={mainContent} tabIndex={-1} className="flex-1">

  <Suspense fallback={<LoadingPage />}>
  <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/signup" element={<SignUpPage />} />
    <Route path="/verify-email" element={<VerifyEmailPage />} />
    <Route path="/oauth/complete" element={<SocialAuthComplete />} />
    <Route path="/signin" element={<SignInPage onSignIn={handleSignIn} />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route
      path="/convert"
      element={
        isAuthenticated && userId
          ? <ConvertPage key={userId} onConvert={handleConvert} onSave={saveResult} onOpenHistory={openHistoryForFile} historyUnlocked={Boolean(vaultUnlock)} />
          : <Navigate to="/signin" />
      }
    />
    <Route
      path="/history"
      element={isAuthenticated && userId ? <PrivateConversionPage key={userId} userId={userId} unlock={vaultUnlock} onUnlockChange={setVaultUnlock}
        pendingFileName={pending?.result.name} onSavePending={savePendingFile} onDiscardPending={() => setPendingFile(undefined)} /> : <Navigate to="/signin?next=history" replace />}
    />
    <Route
      path="/history/older"
      element={isAuthenticated && userId && vaultUnlock ? <HistoryPage key={userId} userId={userId} onMove={moveOlderConversion} onDeleteConversion={handleDeleteConversion} onDownload={handleDownload} /> : <Navigate to="/history?next=older" replace />}
    />
    <Route
      path="/profile"
      element={isAuthenticated ? <ProfilePage onUpdateProfile={handleUpdateProfile} /> : <Navigate to="/signin" />}
    />
    <Route path="/lock" element={<LockDocumentPage key={userId ?? "guest"} userId={isAuthenticated ? userId : undefined} />} />
    <Route path="/private" element={<Navigate to={new URLSearchParams(search).get("next") === "older" ? "/history/older" : "/convert"} replace />} />
    <Route path="/pricing" element={<PricingPage />} />
    <Route path="/privacy" element={<PrivacyPage />} />
    <Route path="/support" element={<SupportPage key={userId ?? "guest"} />} />
    <Route path="/terms" element={<TermsPage />} />
    <Route path="/billing/return" element={<BillingReturn />} />
    <Route path="/admin/*" element={
      !isAuthenticated ? <Navigate to="/signin?next=admin" replace /> :
      user?.adminAccess && userId ? <AdminPage key={userId} userId={userId} access={user.adminAccess} onLogout={confirmLogout} /> :
      <section className="dc-container py-16"><h1 className="text-2xl font-semibold">Admin access required</h1></section>
    } />
    <Route path="*" element={<NotFound />} />
  </Routes>
  </Suspense>
      </main>
      {!authScreen && !adminScreen && <Footer />}
      <AlertDialog open={Boolean(logoutToken) && isAuthenticated} onOpenChange={(open) => {
        if (!open && !signingOut.current) setLogoutToken(undefined);
      }}>
        <AlertDialogContent
          className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-sm gap-4 overflow-y-auto rounded-2xl border-slate-200 bg-white p-5 shadow-2xl sm:p-7"
          overlayClassName="bg-slate-950/55 backdrop-blur-[2px]"
          aria-busy={logoutPending}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = logoutTrigger.current;
            (trigger?.isConnected ? trigger : mainContent.current)?.focus({ preventScroll: true });
            logoutTrigger.current = null;
          }}>
          <span className="grid size-11 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><LogOut size={21} aria-hidden /></span>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="text-xl font-bold tracking-tight text-slate-900">Sign out of DocReshape?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">You’ll need to sign in again to access your account and encrypted History.</AlertDialogDescription>
          </AlertDialogHeader>
          <LockError message={logoutError} />
          <AlertDialogFooter className="mt-2 grid grid-cols-2 gap-2 sm:space-x-0">
            <AlertDialogCancel type="button" className="mt-0 h-11" disabled={logoutPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction type="button" className="h-11 gap-2" disabled={logoutPending} onClick={(event) => {
              event.preventDefault();
              void handleLogout();
            }}>
              {logoutPending && <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden />}
              {logoutPending ? "Signing out…" : "Sign out"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};



export default AppLayout;
