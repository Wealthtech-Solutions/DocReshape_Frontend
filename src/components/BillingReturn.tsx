import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useAppContext } from "@/contexts/AppContext";
import { billingAccountKey, billingService } from "@/services/billingService";

export default function BillingReturn() {
  const [params] = useSearchParams();
  const reference = params.get("reference") || params.get("trxref");
  const { user } = useAppContext();
  const userId = user?._id ?? user?.id;
  const queryClient = useQueryClient();
  const confirmation = useQuery({
    queryKey: ["billing-confirmation", userId, reference],
    queryFn: () => billingService.confirm(reference!),
    enabled: Boolean(userId && reference),
    retry: false,
    refetchInterval: (query) => query.state.data?.status === "pending" && query.state.dataUpdateCount < 16 ? 2500 : false,
  });
  const status = confirmation.data?.status;

  useEffect(() => {
    if (status === "confirmed" && userId) void queryClient.invalidateQueries({ queryKey: billingAccountKey(userId) });
  }, [status, userId, queryClient]);

  let title = "Confirming payment";
  let description = "We’re checking the payment with Paystack. Your plan will activate once it’s confirmed.";
  if (!userId) {
    title = "Sign in to check your payment";
    description = "After signing in, open the billing section of your profile to see your plan.";
  } else if (!reference || status === "failed") {
    title = "Payment unavailable";
    description = "Paystack did not confirm this payment. Return to Pricing if you want to try again.";
  } else if (status === "confirmed") {
    title = "Subscription payment confirmed";
    description = "Open your profile to see your updated plan and conversion allowance.";
  } else if (confirmation.isError) {
    title = "Could not confirm payment";
    description = confirmation.error.message;
  }

  return (
    <div className="min-h-[60vh] bg-[#F6F7FB] px-4 py-12">
      <section className="dc-panel mx-auto max-w-xl p-5 sm:p-8">
        <h1 className="text-2xl font-bold text-[#17203A]">{title}</h1>
        <p role="status" className="my-4 text-[#546078]">{description}</p>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-[#2544C7]">
          {userId ? <Link className="underline" to="/profile#billing">View billing</Link> : <Link className="underline" to="/signin">Sign in</Link>}
          <Link className="underline" to="/pricing">Back to pricing</Link>
          {userId && reference && status !== "confirmed" && status !== "failed" && (
            <button type="button" className="underline" disabled={confirmation.isFetching} onClick={() => void confirmation.refetch()}>
              Check payment again
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
