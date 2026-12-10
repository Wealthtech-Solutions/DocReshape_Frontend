import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { billingAccountKey, billingService, formatBillingDate, type TeamMember, type TeamUsageMember } from "@/services/billingService";

export function EnterpriseTeam({ ownerId }: { ownerId: string }) {
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<TeamMember>();
  const [editing, setEditing] = useState<TeamUsageMember>();
  const [allowance, setAllowance] = useState("");
  const [feedback, setFeedback] = useState("");
  const queryClient = useQueryClient();
  const queryKey = ["enterprise-team", ownerId];
  const team = useQuery({ queryKey, queryFn: ({ signal }) => billingService.team(signal), retry: false, gcTime: 0 });
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey }),
    queryClient.invalidateQueries({ queryKey: billingAccountKey(ownerId) }),
  ]);
  const add = useMutation({
    mutationFn: billingService.addMember,
    onSuccess: async ({ member }) => {
      setEmail("");
      setFeedback(`${member.name} now has team access.`);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: billingService.removeMember,
    onSuccess: async () => {
      setSelected(undefined);
      setFeedback("Team access removed.");
      await refresh();
    },
  });
  const adjust = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) => billingService.setMemberAllowance(id, amount),
    onSuccess: async () => {
      setEditing(undefined);
      setFeedback("Member allowance updated.");
      await refresh();
    },
  });
  const busy = add.isPending || remove.isPending || adjust.isPending;
  const full = Boolean(team.data && team.data.members.length >= team.data.limit);
  const error = add.error ?? remove.error ?? team.error;

  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || busy || full) return;
    setFeedback("");
    remove.reset();
    add.mutate(email);
  }

  return (
    <section id="team" className="dc-panel dc-enterprise-team scroll-mt-4 p-4 sm:p-6" aria-labelledby="enterprise-team-title">
      <h2 id="enterprise-team-title" className="text-2xl font-semibold text-[#17203A]">Team members</h2>
      <p className="mt-2 text-sm text-[#546078]">New seats start at 1,000 conversions. You can move unused conversions between your allowance and each member’s for the current period.</p>
      {team.data && (
        <>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            <p className="font-semibold">{team.data.members.length} of {team.data.limit} member seats used</p>
            <p className="text-slate-600">{team.data.ownerRemaining.toLocaleString()} conversions left for you · Resets {formatBillingDate(team.data.periodEnd)}</p>
          </div>
          <form onSubmit={addMember} className="mt-4">
            <label htmlFor="team-email" className="block text-sm font-medium">Member email</label>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <input id="team-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} disabled={full || busy} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#CDD5E8] px-3 py-2" />
              <button type="submit" disabled={full || busy} className="min-h-11 rounded-lg bg-[#2544C7] px-4 text-sm font-semibold text-white disabled:opacity-60">{add.isPending ? "Adding…" : "Add member"}</button>
            </div>
          </form>
          <ul className="mt-4 grid gap-3">
            {team.data.members.map((member) => (
              <li key={member._id} className="rounded-lg border border-[var(--dc-line)] p-3">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-semibold">{member.name}</p>
                    <p className="text-sm text-[#546078]">{member.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-x-3">
                    <button type="button" className="dc-text-button text-[var(--dc-accent)]" disabled={busy} onClick={() => {
                      adjust.reset(); setSelected(undefined); setFeedback(""); setEditing(member); setAllowance(String(member.allowance));
                    }} aria-label={`Edit allowance for ${member.name}`}>Edit allowance</button>
                    <button type="button" disabled={busy} onClick={() => { add.reset(); remove.reset(); setEditing(undefined); setSelected(member); }} className="min-h-11 text-sm font-semibold text-red-800 underline" aria-label={`Remove ${member.name}`}>Remove</button>
                  </div>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 rounded-md bg-[var(--dc-bg)] p-2 text-sm">
                  <div><dt className="text-slate-600">Used</dt><dd className="font-semibold tabular-nums">{member.used.toLocaleString()}</dd></div>
                  <div><dt className="text-slate-600">Left</dt><dd className="font-semibold tabular-nums">{member.remaining.toLocaleString()}</dd></div>
                  <div><dt className="text-slate-600">Allowance</dt><dd className="font-semibold tabular-nums">{member.allowance.toLocaleString()}</dd></div>
                </dl>
                {editing?._id === member._id && <form className="mt-3 grid gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  if (!allowance.trim() || busy) return;
                  adjust.mutate({ id: member._id, amount: Number(allowance) });
                }}>
                  <label className="dc-lock-label">Conversions for this period
                    <input className="dc-lock-input max-w-64" type="number" step={1} min={member.used} max={member.allowance + team.data.ownerRemaining}
                      value={allowance} onChange={(event) => setAllowance(event.target.value)} disabled={busy} required />
                  </label>
                  {adjust.error && <p role="alert" className="text-sm text-red-800">{adjust.error.message}</p>}
                  <div className="dc-lock-actions">
                    <button type="submit" className="dc-button" disabled={busy}>{adjust.isPending ? "Saving…" : "Save allowance"}</button>
                    <button type="button" className="dc-text-button dc-lock-secondary" disabled={busy} onClick={() => setEditing(undefined)}>Cancel</button>
                  </div>
                </form>}
              </li>
            ))}
          </ul>
        </>
      )}
      {selected && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
          <p>Remove team access for {selected.name}?</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => { setFeedback(""); remove.mutate(selected._id); }} className="min-h-11 font-semibold text-red-800 underline">{remove.isPending ? "Removing…" : "Confirm removal"}</button>
            <button type="button" disabled={busy} onClick={() => setSelected(undefined)} className="min-h-11 font-semibold underline">Cancel</button>
          </div>
        </div>
      )}
      {team.isPending && <p role="status" className="mt-3 text-sm">Loading team members…</p>}
      {feedback && <p role="status" className="mt-3 text-sm text-[#2544C7]">{feedback}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error.message}</p>}
      {team.isError && <button type="button" onClick={() => void team.refetch()} className="min-h-11 text-sm font-semibold underline">Retry loading team</button>}
    </section>
  );
}
