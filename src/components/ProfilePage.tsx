import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { billingService, formatBillingDate, useBillingAccount } from '@/services/billingService';
import { EnterpriseTeam } from './EnterpriseTeam';
import { PaidWorkspaceHeader, WorkspacePlanMark } from "./PaidWorkspace";

import { useAppContext } from '../contexts/AppContext';

interface ProfilePageProps {
  onUpdateProfile: (updates: { name: string; email: string; country: string }) => Promise<boolean>;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onUpdateProfile }) => {
  const { user } = useAppContext();
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase() || "D";
  const userId = user?._id ?? user?.id;
  const billing = useBillingAccount(userId);
  const account = billing.data;
  const paidPlan = account?.plan.id === "pro" || account?.plan.id === "enterprise" ? account.plan.id : undefined;
  const { hash } = useLocation();
  const [managing, setManaging] = useState(false);
  const [billingError, setBillingError] = useState("");

  useEffect(() => {
    if (hash === "#billing" || hash === "#team") document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash, account?.teamRole]);

  const openBilling = async () => {
    setManaging(true);
    setBillingError("");
    try {
      const { url } = await billingService.manage();
      window.location.assign(url);
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : "Could not open Paystack.");
      setManaging(false);
    }
  };

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [country, setCountry] = useState(user?.country ?? "");

 

  const handleSave = async () => {
    setSaving(true);
    try {
      if (await onUpdateProfile({ name, email, country })) setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dc-profile min-h-screen py-8 sm:py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {account && paidPlan ? <PaidWorkspaceHeader account={account} title="Profile & billing" profile /> :
          <h1 className="dc-page-title mb-6 sm:mb-8">Profile &amp; billing</h1>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="min-w-0 space-y-5 lg:col-span-2">
            <div className="dc-panel p-4 sm:p-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-semibold text-[#17203A]">Personal Information</h2>
                {!editing && (
                  <button onClick={() => { setName(user?.name ?? ""); setEmail(user?.email ?? ""); setCountry(user?.country ?? ""); setEditing(true); }} className="min-h-11 px-4 py-2 bg-[#B9C7FF] text-[#17203A] rounded-md hover:bg-[#ABBBFF]">
                    Edit
                  </button>
                )}
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#17203A] mb-1">Full Name</label>
                  <input type="text" value={editing ? name : user?.name ?? ""} onChange={(e) => setName(e.target.value)} disabled={!editing || saving} className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#B9C7FF] disabled:bg-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#17203A] mb-1">Email</label>
                  <input type="email" value={editing ? email : user?.email ?? ""} onChange={(e) => setEmail(e.target.value)} disabled={!editing || saving} className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#B9C7FF] disabled:bg-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#17203A] mb-1">Country</label>
                  <input type="text" value={editing ? country : user?.country ?? ""} onChange={(e) => setCountry(e.target.value)} disabled={!editing || saving} className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#B9C7FF] disabled:bg-gray-100" />
                </div>
                {editing && (
                  <div className="flex flex-wrap gap-3">
                    <button onClick={handleSave} disabled={saving} className="min-h-11 px-4 py-2 sm:px-6 bg-[#B9C7FF] text-[#17203A] rounded-md hover:bg-[#ABBBFF]">
                      {saving ? "Saving…" : "Save Changes"}
                    </button>
                    <button onClick={() => setEditing(false)} disabled={saving} className="min-h-11 px-4 py-2 sm:px-6 border border-gray-300 rounded-md hover:bg-gray-50">
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            <section className="dc-panel p-4 sm:p-6" aria-labelledby="profile-security-title">
              <h2 id="profile-security-title" className="text-xl font-semibold">Passwords &amp; private files</h2>
              <p className="mt-2 text-sm text-[#546078]">Your account password signs you in. Your vault passphrase unlocks encrypted history.</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-[#2544C7] underline">
                <Link to="/history?manage=passphrase" className="inline-flex min-h-11 items-center">Change vault passphrase</Link>
                <Link to="/forgot-password" className="inline-flex min-h-11 items-center">Reset account password</Link>
              </div>
            </section>

            <section id="billing" className="scroll-mt-4 dc-panel p-4 sm:p-6">
              <h2 className="mb-4 text-2xl font-semibold text-[#17203A]">Billing and usage</h2>
              {billing.isPending && <p role="status" className="text-sm text-gray-600">Loading your plan…</p>}
              {billing.isError && (
                <div role="alert" className="text-sm text-red-800">
                  <p>{billing.error.message}</p>
                  <button type="button" onClick={() => void billing.refetch()} className="mt-2 font-semibold underline">Try again</button>
                </div>
              )}
              {account && (
                <>
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    <div className="rounded-lg bg-[#F6F7FB] p-3">
                      <dt className="text-[#546078]">Current plan</dt>
                      <dd className="mt-1 font-semibold text-[#17203A]">{account.lifetime && account.teamRole === "owner" ? "Lifetime Enterprise" : account.plan.name}</dd>
                    </div>
                    <div className="rounded-lg bg-[#F6F7FB] p-3">
                      <dt className="text-[#546078]">{account.teamRole ? "Your conversions this period" : "Conversions this period"}</dt>
                      <dd className="mt-1 font-semibold text-[#17203A]">{account.used.toLocaleString()} of {(account.allowance ?? account.plan.conversions).toLocaleString()} used · {account.remaining.toLocaleString()} left</dd>
                    </div>
                    <div className="rounded-lg bg-[#F6F7FB] p-3">
                      <dt className="text-[#546078]">File size limit</dt>
                      <dd className="mt-1 font-semibold text-[#17203A]">{account.plan.uploadMb} MB per file</dd>
                    </div>
                    <div className="rounded-lg bg-[#F6F7FB] p-3">
                      <dt className="text-[#546078]">Document locks</dt>
                      <dd className="mt-1 font-semibold text-[#17203A]">{account.lockRemaining === null ? "Unlimited" : `${account.lockRemaining} of ${account.plan.documentLocks} left this month`}</dd>
                    </div>
                    <div className="rounded-lg bg-[#F6F7FB] p-3">
                      <dt className="text-[#546078]">{account.lifetime ? "Allowance resets (UTC)" : account.renewsAt ? "Next renewal" : account.plan.id !== "free" ? "Paid access ends" : "Allowance resets"}</dt>
                      <dd className="mt-1 font-semibold text-[#17203A]">{formatBillingDate(account.renewsAt ?? account.periodEnd)}</dd>
                    </div>
                  </dl>
                  {account.lifetime && account.teamRole === "owner" && <p className="mt-3 text-sm text-[#546078]">Enterprise is included with Super Admin access. Your allowance and your team’s seats reset each calendar month.</p>}
                  {account.teamRole === "member" && <p className="mt-3 text-sm text-[#546078]">You have access through an Enterprise team. The owner manages billing and membership.</p>}
                  {account.status === "past_due" && <p role="status" className="mt-3 text-sm text-[#8A5213]">{account.teamRole === "member" ? "The team’s last renewal failed." : "Your last renewal failed. Use Paystack to update your payment method."}</p>}
                  {account.status === "canceling" && <p role="status" className="mt-3 text-sm text-[#546078]">{account.plan.name} access will end on {formatBillingDate(account.periodEnd)}.</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    {account.canManageBilling && (
                      <button type="button" onClick={() => void openBilling()} disabled={managing} className="min-h-11 rounded-lg bg-[#2544C7] px-4 text-sm font-semibold text-white disabled:opacity-60">
                        {managing ? "Opening Paystack…" : "Manage billing in Paystack"}
                      </button>
                    )}
                    {account.plan.id === "free" && <Link to="/pricing" className="py-2 text-sm font-semibold text-[#2544C7] underline">View paid plans</Link>}
                  </div>
                  {billingError && <p role="alert" className="mt-2 text-sm text-red-800">{billingError}</p>}
                </>
              )}
            </section>
            {account?.teamRole === "owner" && userId && <EnterpriseTeam key={userId} ownerId={userId} />}
          </div>

          <div className="space-y-6">
            <div className="dc-panel dc-profile-identity p-4 sm:p-6 text-center">
              <span aria-hidden className="dc-convert-icon mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full text-2xl font-semibold">{initials}</span>
              <h3 className="font-semibold text-[#17203A] text-lg [overflow-wrap:anywhere]">{user?.name.toLocaleUpperCase()}</h3>
              <p className="text-sm text-gray-500 mb-4 [overflow-wrap:anywhere]">{user?.email}</p>
              {paidPlan ? <WorkspacePlanMark plan={paidPlan} /> : account && <span className="inline-block rounded-full bg-[#EAEEFF] px-4 py-2 text-sm font-semibold text-[#2544C7]">Free plan</span>}
            </div>

            <div className="dc-panel p-4 sm:p-6">
              <h3 className="font-semibold text-[#17203A] mb-4">Account Details</h3>
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span className="text-gray-600">Member Since</span>
                  <span className="font-medium">{new Date(user?.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
