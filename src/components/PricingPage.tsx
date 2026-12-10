import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";
import { billingService, formatNaira, useBillingAccount, type PaidPlan } from "@/services/billingService";

const descriptions = {
  free: "For occasional conversions and password protection.",
  pro: "For people who regularly work with scans, reports and larger files.",
  enterprise: "For teams that want one bill and a shared conversion allowance.",
};

export function PricingPage() {
  const { user } = useAppContext();
  const billing = useBillingAccount(user?._id ?? user?.id);
  const catalog = useQuery({ queryKey: ["billing-plans"], queryFn: billingService.plans, retry: false });
  const [pending, setPending] = useState<PaidPlan>();
  const [error, setError] = useState<{ plan: PaidPlan; message: string }>();
  const currentPlan = billing.data?.plan.id;

  const startCheckout = async (plan: PaidPlan) => {
    if (pending) return;
    setPending(plan);
    setError(undefined);
    try {
      const { url } = await billingService.checkout(plan);
      window.location.assign(url);
    } catch (failure) {
      setError({ plan, message: failure instanceof Error ? failure.message : "Could not open checkout." });
      setPending(undefined);
    }
  };

  const button = "inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#2544C7] px-4 text-sm font-semibold text-white hover:bg-[#1833A9] disabled:bg-[#EAEDF5] disabled:text-[#546078]";

  return (
    <div className="min-h-screen bg-[#F6F7FB] px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="dc-workspace-header mb-8">
          <h1>Choose your plan</h1>
          <p className="mt-2 max-w-xl text-[#546078]">Start with everyday conversions. Upgrade for editable Word files, unlimited password protection, or a shared plan for your team.</p>
        </header>

        {catalog.isPending && <p role="status" className="text-center">Loading plans…</p>}
        {catalog.isError && (
          <div role="alert" className="rounded-xl bg-white p-5 text-center">
            <p>{catalog.error.message}</p>
            <button className="mt-2 font-semibold underline" onClick={() => void catalog.refetch()}>Try again</button>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.data?.plans.map((plan) => (
            <section key={plan.id} className={"flex flex-col rounded-lg border bg-white p-5 sm:p-6 " +
              (plan.id === "pro" ? "border-t-4 border-[#2544C7]" : "border-t-4 border-[#DCE1EC]")}>
              <h2 className="text-xl font-bold text-[#17203A]">{plan.name}</h2>
              <p className="mt-2 text-sm text-[#546078] lg:min-h-10">{descriptions[plan.id]}</p>
              <p className="mt-3 text-4xl font-bold tracking-tight text-[#17203A]">
                {formatNaira(plan.priceMinor)}
                <span className="ml-2 text-sm font-normal text-[#546078]">{plan.id !== "free" ? "per month" : ""}</span>
              </p>
              <ul className="mb-7 mt-5 space-y-3 text-sm text-[#27344E]">
                <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />{plan.conversions.toLocaleString()} conversions per {plan.id === "free" ? "calendar month" : "billing month"}</li>
                <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />Convert files up to {plan.uploadMb} MB each</li>
                <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />{plan.documentLocks === null ? "Unlimited document locks" : `${plan.documentLocks} document lock per calendar month`}</li>
                <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />{plan.editableWord ? "Edit text and tables from PDFs in Word" : "Preserve PDF pages as images in Word"}</li>
                {plan.teamMembers > 0 ? (
                  <>
                    <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />One owner and up to {plan.teamMembers} additional members</li>
                    <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />{(plan.conversions / (plan.teamMembers + 1)).toLocaleString()} conversions reserved per added seat</li>
                    <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />Add or remove members from one account</li>
                    <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />Separate files and history for each member</li>
                  </>
                ) : <li className="flex gap-2"><Check size={18} className="shrink-0 text-[#2544C7]" aria-hidden />Personal conversion history and downloads</li>}
              </ul>
              <div className="mt-auto">
                {plan.id === "free" ? (
                  <Link to={user ? "/convert" : "/signup"} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#CDD5E8] px-4 text-sm font-semibold text-[#2544C7] hover:bg-[#F0F3FF]">
                    {user ? "Open converter" : "Start for free"}
                  </Link>
                ) : currentPlan === plan.id ? (
                  <Link to="/profile#billing" className={button}>{billing.data?.teamRole === "member" ? "View team usage" : `Manage ${plan.name}`}</Link>
                ) : currentPlan && currentPlan !== "free" ? (
                  <Link to="/profile#billing" className={button}>View current plan</Link>
                ) : !user && plan.checkoutAvailable ? (
                  <Link to="/signin?next=pricing" className={button}>Sign in to upgrade</Link>
                ) : (
                  <button type="button" className={button} disabled={Boolean(pending) || !plan.checkoutAvailable || Boolean(user && billing.isPending)} onClick={() => void startCheckout(plan.id as PaidPlan)}>
                    {pending === plan.id ? "Opening checkout…" : `Choose ${plan.name}`}
                  </button>
                )}
                {plan.id !== "free" && !plan.checkoutAvailable && <p className="mt-2 text-sm text-[#546078]">Online checkout is currently unavailable.</p>}
                {error?.plan === plan.id && <p role="alert" className="mt-2 text-sm text-red-800">{error.message}</p>}
              </div>
            </section>
          ))}
        </div>
        {catalog.data && (
          <section className="mt-7 grid gap-5 rounded-lg border border-[#DCE1EC] bg-white p-5 text-sm sm:grid-cols-2 sm:p-7" aria-label="Included with every plan">
            <div>
              <h2 className="font-semibold text-[#17203A]">Convert common document formats</h2>
              <p className="mt-1 text-[#546078]">Work with supported combinations of PDF, DOCX, XLSX, CSV, JSON, HTML, text and Markdown.</p>
            </div>
            <div>
              <h2 className="font-semibold text-[#17203A]">Keep passwords and locked files on your device</h2>
              <p className="mt-1 text-[#546078]">Lock a PDF directly or put another file in a protected ZIP. Locks use a separate allowance from conversions.</p>
            </div>
          </section>
        )}
        <p className="mx-auto mt-7 max-w-xl text-center text-sm text-[#546078]">
          Paid plans renew monthly through Paystack. Cancel from Profile before the next charge and keep access until your paid period ends.
        </p>
      </div>
    </div>
  );
}
