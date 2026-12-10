import { ArrowRight, Building2, FilePenLine, Gem, LockKeyhole, ShieldCheck, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { BillingAccount, PaidPlan } from "@/services/billingService";
import "./paid-workspace.css";

const count = new Intl.NumberFormat("en-NG");

export function WorkspacePlanMark({ plan }: { plan: PaidPlan }) {
  const Icon = plan === "enterprise" ? Building2 : Gem;
  return <span className="dc-workspace-plan-mark" data-plan={plan}><Icon size={15} aria-hidden />{plan === "enterprise" ? "Enterprise" : "Pro"}</span>;
}

export function PaidWorkspaceHeader({ account, title, description, profile = false }: {
  account: BillingAccount;
  title: string;
  description?: string;
  profile?: boolean;
}) {
  if (account.plan.id === "free") return null;
  const enterprise = account.plan.id === "enterprise";
  const allowance = account.allowance ?? account.plan.conversions;
  const used = Math.min(allowance, Math.max(0, account.used));
  const available = Math.max(0, account.remaining);
  const membership = account.lifetime && account.teamRole === "owner" ? "Lifetime access" :
    account.teamRole === "owner" ? "Team owner" : account.teamRole === "member" ? "Team member" : undefined;
  return <header className="dc-paid-masthead" data-plan={account.plan.id}>
    <div className="dc-paid-masthead-copy">
      <div className="dc-paid-masthead-plan">
        <WorkspacePlanMark plan={account.plan.id} />
        {membership && <span>{membership}</span>}
      </div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
      <div className="dc-paid-masthead-links">
        {profile ? <Link to="/convert">Open converter <ArrowRight size={16} aria-hidden /></Link> :
          enterprise && account.teamRole === "owner" ? <Link to="/profile#team">Manage team seats <ArrowRight size={16} aria-hidden /></Link> :
            <span><ShieldCheck size={16} aria-hidden />Files are converted on this device</span>}
      </div>
    </div>
    <div className="dc-paid-masthead-usage">
      <div className="dc-paid-usage-label"><span>{enterprise && account.teamRole === "member" ? "Your seat allowance" : "Conversion allowance"}</span>
        {enterprise && <UsersRound size={17} aria-hidden />}
      </div>
      <p><strong>{count.format(available)}</strong> <span>conversions left</span></p>
      <meter min={0} max={Math.max(1, allowance)} value={used} aria-label="Conversions used this period" />
      <div className="dc-paid-usage-foot"><span>{count.format(used)} used of {count.format(allowance)}</span>
        {!profile && <Link to="/profile#billing">View usage <ArrowRight size={14} aria-hidden /></Link>}
      </div>
    </div>
  </header>;
}

export function PaidWorkspaceTools({ account }: { account: BillingAccount }) {
  return <aside className="dc-panel dc-paid-tools" aria-labelledby="paid-tools">
    <h2 id="paid-tools">Your conversion tools</h2>
    <ul>
      <li><span><FilePenLine size={18} aria-hidden /></span><div><strong>Editable Word exports</strong><p>Available for PDFs with selectable text.</p></div></li>
      <li><span><Gem size={18} aria-hidden /></span><div><strong>{account.plan.uploadMb} MB per file</strong><p>Upload allowance on this plan.</p></div></li>
      <li><span><LockKeyhole size={18} aria-hidden /></span><div><strong>Unlimited document locks</strong><Link to="/lock">Protect a document <ArrowRight size={14} aria-hidden /></Link></div></li>
    </ul>
  </aside>;
}
