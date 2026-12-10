import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, ChartColumn, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, CreditCard,
  FileText, Inbox, LayoutDashboard, LoaderCircle, LockKeyhole, LogOut, Mail, RefreshCw, Search, ShieldCheck, ShieldMinus,
  UserRoundCheck, UserRoundX, UsersRound, type LucideIcon,
} from "lucide-react";
import { useAppContext } from "@/contexts/AppContext";
import { toast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminRequestError, adminService, type AdminAccess, type AdminAccount, type AdminOverview, type AccountStatus, type PendingSignup } from "@/services/adminService";
import { formatNaira } from "@/services/billingService";
import { RevenueReport, revenuePeriods } from "./AdminRevenue";
import "./admin.css";

const labels: Record<string, string> = {
  free: "Free", pro: "Pro", enterprise: "Enterprise", user: "User", admin: "Admin", super_admin: "Super admin",
  active: "Active", suspended: "Suspended", past_due: "Past due", canceling: "Canceling", expired: "Expired", included: "Included",
  queued: "Queued", sending: "Sending", sent: "Sent", failed: "Failed", skipped: "Skipped",
  complaint: "Complaint", suggestion: "Suggestion",
};
const planKeys = ["free", "pro", "enterprise"];
const paidPlans = ["pro", "enterprise"] as const;
const billingStatuses = ["active", "past_due", "canceling", "expired"] as const;
const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });
const dateTime = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
const count = new Intl.NumberFormat("en-NG");
const fieldClass = "admin-field";
const buttonClass = "admin-button";
const panelClass = "admin-panel";
const adminTabs = [
  { title: "Overview", to: "/admin", icon: LayoutDashboard },
  { title: "Users", to: "/admin/users", icon: UsersRound },
  { title: "Pending users", to: "/admin/pending-users", icon: Mail, compactTitle: "Pending" },
  { title: "Subscriptions", to: "/admin/subscriptions", icon: CreditCard, compactTitle: "Billing" },
  { title: "Revenue", to: "/admin/revenue", icon: ChartColumn, restricted: true },
  { title: "Feedback", to: "/admin/feedback", icon: Inbox, compactTitle: "Inbox" },
  { title: "Audit", to: "/admin/audit", icon: ClipboardList, restricted: true },
];

function useAdminQuery<T>(userId: string, name: string, load: (signal: AbortSignal) => Promise<T>, filters = "") {
  return useQuery({
    queryKey: ["admin", userId, name, filters],
    queryFn: ({ signal }) => load(signal),
    retry: false,
    gcTime: 0,
  });
}

function ErrorNotice({ error, retry }: { error: Error; retry?: () => void }) {
  const { fetchUser } = useAppContext();
  const denied = error instanceof AdminRequestError && [401, 403, 404].includes(error.status ?? 0);
  useEffect(() => {
    if (denied) void fetchUser();
  }, [denied]);
  return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
    {error.message}
    {retry && !denied && <button type="button" className="ml-3 font-semibold underline" onClick={retry}>Try again</button>}
  </div>;
}

function Pending() {
  return <p className="admin-empty" role="status"><LoaderCircle size={18} className="animate-spin" aria-hidden />Loading…</p>;
}

function Revenue({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams();
  const days = revenuePeriods.find((period) => String(period) === params.get("days")) ?? 30;
  const query = useAdminQuery(userId, "revenue", (signal) => adminService.revenue(days, signal), String(days));
  return <div className="admin-revenue">
    <div className="admin-revenue-toolbar">
      <div><h1>Revenue</h1><p>Confirmed subscription payments in naira</p></div>
      <label className="admin-revenue-range"><span>Reporting period</span>
        <select className={fieldClass} value={days} onChange={(event) => setParams({ days: event.target.value })}>
          {revenuePeriods.map((period) => <option key={period} value={period}>Last {period} days</option>)}
        </select>
      </label>
    </div>
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : query.data ?
      <RevenueReport key={`${days}-${query.data.end}`} report={query.data} /> : <Pending />}
  </div>;
}

function Overview({ userId }: { userId: string }) {
  const query = useAdminQuery(userId, "overview", adminService.overview);
  return <div className="admin-overview">
    <div className="admin-overview-heading">
      <h1>Overview</h1>
      <button type="button" className={buttonClass} disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RefreshCw size={16} className={query.isFetching ? "motion-safe:animate-spin" : undefined} aria-hidden />
        {query.isFetching ? "Refreshing…" : "Refresh"}
      </button>
    </div>
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> :
      query.data ? <OverviewData {...query.data} /> : <Pending />}
  </div>;
}

function OverviewData({ accounts, signups, suspended, pending, subscriptions }: AdminOverview) {
  const billingRows = billingStatuses.map((status) => ({
    status,
    plans: paidPlans.map((plan) => ({
      plan,
      value: subscriptions.find((entry) => entry.plan === plan && entry.status === status)?.count ?? 0,
    })),
  }));
  const pastDue = billingRows.find((row) => row.status === "past_due")?.plans.reduce((sum, entry) => sum + entry.value, 0) ?? 0;
  const queues = [
    { label: "Pending signups", value: pending, to: "/admin/pending-users", icon: Mail, tone: "pending" },
    { label: "Past-due subscriptions", value: pastDue, to: "/admin/subscriptions?status=past_due", icon: CreditCard, tone: "past_due" },
    { label: "Suspended accounts", value: suspended, to: "/admin/users?status=suspended", icon: UserRoundX, tone: "suspended" },
  ];
  return <>
    <div className="admin-summary">
      <section className="admin-queue" aria-labelledby="admin-queue-heading">
        <h2 id="admin-queue-heading">Needs review</h2>
        <ul>
          {queues.map(({ label, value, to, icon: Icon, tone }) => <li key={to}>
            <Link to={to}>
              <span className="admin-queue-icon" data-tone={tone}><Icon size={17} aria-hidden /></span>
              <span>{label}</span><strong>{count.format(value)}</strong><ChevronRight size={16} aria-hidden />
            </Link>
          </li>)}
        </ul>
      </section>
      <section className="admin-accounts" aria-labelledby="admin-accounts-heading">
        <h2 id="admin-accounts-heading">Account activity</h2>
        <Link to="/admin/users" className="admin-account-total">
          <strong>{count.format(accounts)}</strong>
          <span>Completed accounts <ArrowUpRight size={17} aria-hidden /></span>
        </Link>
        <Link to="/admin/users?recent=30d" className="admin-account-recent">
          <strong>{count.format(signups)}</strong><span>Signups in the last 30 days</span><ArrowUpRight size={17} aria-hidden />
        </Link>
      </section>
    </div>
    <section aria-labelledby="admin-billing-heading" className="admin-billing-report">
      <div className="admin-section-heading">
        <h2 id="admin-billing-heading">Subscriptions by status</h2>
        <Link to="/admin/subscriptions" className="admin-inline-link">View subscriptions <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <table className="admin-billing-matrix" aria-labelledby="admin-billing-heading">
        <thead><tr>
          <th scope="col">Status</th>
          {paidPlans.map((plan) => <th key={plan} scope="col"><Link to={`/admin/subscriptions?plan=${plan}`}>{labels[plan]}</Link></th>)}
        </tr></thead>
        <tbody>
          {billingRows.map(({ status, plans }) => <tr key={status}>
            <th scope="row"><Status value={status} /></th>
            {plans.map(({ plan, value }) => <td key={plan}>
              <Link to={`/admin/subscriptions?plan=${plan}&status=${status}`} aria-label={`${labels[plan]} ${labels[status].toLowerCase()} subscriptions, ${count.format(value)}`}>
                {count.format(value)}<ChevronRight size={16} aria-hidden />
              </Link>
            </td>)}
          </tr>)}
        </tbody>
      </table>
    </section>
  </>;
}

function Status({ value }: { value: string }) {
  return <span className="admin-status" data-status={value}><span className="admin-status-dot" data-status={value} aria-hidden />{labels[value]}</span>;
}

function Filter({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label className="min-w-0 space-y-1 text-sm font-medium text-slate-700">
    <span>{label}</span>
    <select className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">All</option>
      {options.map((option) => <option key={option} value={option}>{labels[option]}</option>)}
    </select>
  </label>;
}

function PageControls({ page, pageSize, total, setPage }: { page: number; pageSize: number; total: number; setPage: (page: number) => void }) {
  const first = (page - 1) * pageSize + 1;
  return <div className="admin-pagination">
    <p>{first <= total ? `${count.format(first)}–${count.format(Math.min(page * pageSize, total))} of ${count.format(total)}` : `${count.format(total)} results`}</p>
    <div className="flex gap-2">
      <button type="button" className={buttonClass} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} aria-hidden />Previous</button>
      <button type="button" className={buttonClass} disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Next<ChevronRight size={16} aria-hidden /></button>
    </div>
  </div>;
}

function AccountIdentity({ name, email }: { name: string; email: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  return <div className="admin-identity">
    <span className="admin-avatar" aria-hidden>{initials || <UsersRound size={16} />}</span>
    <div>
      <p>{name}</p>
      <span>{email}</span>
    </div>
  </div>;
}

function useListFilters(keys: string[]) {
  const [params, setParams] = useSearchParams();
  const filters = new URLSearchParams();
  for (const key of ["page", ...keys]) {
    const value = params.get(key);
    if (value) filters.set(key, value);
  }
  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== "page" && key !== "id") next.delete("page");
    setParams(next);
  }
  return { params, filters, set };
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="admin-empty">{children}</p>;
}

type Change = { role: "admin" | "user" } | { status: AccountStatus };
type AccountAction = "suspend" | "restore" | "promote" | "demote";

const accountActions: Record<AccountAction, { label: string; icon: LucideIcon; change: Change }> = {
  suspend: { label: "Suspend account", icon: UserRoundX, change: { status: "suspended" } },
  restore: { label: "Restore account", icon: UserRoundCheck, change: { status: "active" } },
  promote: { label: "Promote to Admin", icon: ShieldCheck, change: { role: "admin" } },
  demote: { label: "Remove admin access", icon: ShieldMinus, change: { role: "user" } },
};

function allowedAccountActions(account: AdminAccount, userId: string, access: AdminAccess): AccountAction[] {
  if (account.id === userId || account.role === "super_admin" || (access === "admin" && account.role !== "user")) return [];
  const actions: AccountAction[] = [account.status === "active" ? "suspend" : "restore"];
  if (access === "super_admin") {
    if (account.role === "admin") actions.push("demote");
    else if (account.status === "active") actions.push("promote");
  }
  return actions;
}

function AccountActionsNotice() {
  return <div className="admin-action-notice">
    <LockKeyhole size={18} aria-hidden />
    <div><strong>Account changes are unavailable</strong>
      <p>Changing roles, suspending, and restoring accounts require MongoDB transactions. This database runs without transaction support.</p>
    </div>
  </div>;
}

function AccountMenu({ account, actions, available, open }: {
  account: AdminAccount;
  actions: AccountAction[];
  available: boolean;
  open: (trigger: HTMLButtonElement | null, action?: AccountAction) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);
  function select(action?: AccountAction) {
    openingDialog.current = true;
    open(trigger.current, action);
  }
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <button ref={trigger} type="button" className="admin-button admin-row-actions" aria-label={`Actions for ${account.name}`}>
        Actions <ChevronDown size={15} aria-hidden />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent className="admin-action-menu" align="end" onCloseAutoFocus={(event) => {
      if (openingDialog.current) event.preventDefault();
      openingDialog.current = false;
    }}>
      <DropdownMenuItem onSelect={() => select()}><FileText size={15} aria-hidden />View account</DropdownMenuItem>
      {actions.length > 0 && <>
        <DropdownMenuSeparator />
        {!available && <DropdownMenuLabel className="admin-menu-note">Changes unavailable</DropdownMenuLabel>}
        {actions.map((action) => {
          const { label, icon: Icon } = accountActions[action];
          return <DropdownMenuItem key={action} disabled={!available} onSelect={() => select(action)} data-danger={action === "suspend"}>
            <Icon size={15} aria-hidden />{label}
          </DropdownMenuItem>;
        })}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function Users({ userId, access }: { userId: string; access: AdminAccess }) {
  const { params, filters, set } = useListFilters(["search", "plan", "status", "recent"]);
  const search = params.get("search") ?? "";
  const [draft, setDraft] = useState(search);
  const [selection, setSelection] = useState<{ id: string; action?: AccountAction; trigger: HTMLButtonElement | null }>();
  useEffect(() => { setDraft(search); }, [search]);
  const id = params.get("id");
  const query = useAdminQuery(userId, "users", (signal) => adminService.users(filters, signal), filters.toString());
  const selected = selection?.id === id ? selection : undefined;
  const changesAvailable = query.data?.accountChangesAvailable !== false;
  function searchUsers(event: FormEvent) {
    event.preventDefault();
    set("search", draft.trim());
  }
  return <section aria-label="User directory" className={panelClass}>
    <div className="admin-toolbar admin-users-toolbar">
      <form onSubmit={searchUsers} className="space-y-1 text-sm font-medium text-slate-700">
        <label htmlFor="admin-account-search">Search users</label>
        <div className="admin-search">
          <Search size={16} aria-hidden />
          <input id="admin-account-search" className={fieldClass} placeholder="Name or email" type="search" maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className={buttonClass}>Search</button>
        </div>
      </form>
      <Filter label="Plan" value={params.get("plan") ?? ""} options={planKeys} onChange={(value) => set("plan", value)} />
      <Filter label="Account status" value={params.get("status") ?? ""} options={["active", "suspended"]} onChange={(value) => set("status", value)} />
    </div>
    {params.get("recent") && <button type="button" className="admin-clear-filter" onClick={() => set("recent", "")}>Clear last 30 days filter</button>}
    {!changesAvailable && <AccountActionsNotice />}
    <div>
      {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !query.data ? <Pending /> : <>
          {query.data.items.length === 0 ? <Empty>No accounts found.</Empty> :
          <table className="admin-table admin-user-table" aria-label="User accounts" role="table">
            <thead role="rowgroup"><tr role="row">
              <th scope="col" role="columnheader">Account</th><th scope="col" role="columnheader">Plan &amp; billing</th>
              <th scope="col" role="columnheader">Role</th><th scope="col" role="columnheader">Account status</th>
              <th scope="col" role="columnheader">Joined</th><th scope="col" role="columnheader">Actions</th>
            </tr></thead>
            <tbody role="rowgroup">
              {query.data.items.map((account) => <tr key={account.id} role="row">
                <td role="cell"><AccountIdentity name={account.name} email={account.email} /></td>
                <td role="cell"><span className="admin-mobile-label" aria-hidden>Plan &amp; billing</span>
                  <p className="admin-cell-title">{labels[account.plan]}{account.membership && ` · ${account.membership}`}</p>
                  {account.billingStatus !== "free" && <p className="admin-cell-note">{labels[account.billingStatus]}</p>}
                </td>
                <td role="cell"><span className="admin-mobile-label" aria-hidden>Role</span>
                  <span className="admin-table-role" data-privileged={account.role !== "user"}>{labels[account.role]}</span>
                </td>
                <td role="cell"><span className="admin-mobile-label" aria-hidden>Account status</span><Status value={account.status} /></td>
                <td role="cell"><span className="admin-mobile-label" aria-hidden>Joined</span><time dateTime={account.createdAt}>{date.format(new Date(account.createdAt))}</time></td>
                <td role="cell"><AccountMenu account={account} actions={allowedAccountActions(account, userId, access)} available={changesAvailable}
                  open={(trigger, action) => { setSelection({ id: account.id, action, trigger }); set("id", account.id); }} /></td>
              </tr>)}
            </tbody>
          </table>}
        <PageControls {...query.data} setPage={(page) => set("page", String(page))} />
      </>}
    </div>
    {id && !query.error && <AccountDialog key={id} id={id} userId={userId} access={access} initialAction={selected?.action}
      returnFocus={selected?.trigger} close={() => { setSelection(undefined); set("id", ""); }} />}
  </section>;
}

function AccountDialog({ id, userId, access, initialAction, returnFocus, close }: {
  id: string;
  userId: string;
  access: AdminAccess;
  initialAction?: AccountAction;
  returnFocus?: HTMLButtonElement | null;
  close: () => void;
}) {
  const query = useAdminQuery(userId, "details", (signal) => adminService.account(id, signal), id);
  const client = useQueryClient();
  const [action, setAction] = useState(initialAction);
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: (next: Change) => "role" in next ? adminService.changeRole(id, next.role) : adminService.changeStatus(id, next.status, reason.trim()),
    onSuccess: async ({ changed }) => {
      await client.invalidateQueries({ queryKey: ["admin", userId] });
      setAction(undefined);
      setReason("");
      toast({ title: changed ? "Account updated" : "Account already up to date", variant: "success" });
    },
  });
  const account = query.data;
  const available = account?.accountChangesAvailable !== false;
  const actions = account ? allowedAccountActions(account, userId, access) : [];
  const selected = action && available && actions.includes(action) ? accountActions[action] : undefined;
  const change = selected?.change;
  function cancelChange() {
    mutation.reset();
    setAction(undefined);
    setReason("");
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) close(); }}>
    <DialogContent className="admin-dialog max-h-[90dvh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={(event) => {
      if (returnFocus?.isConnected) { event.preventDefault(); returnFocus.focus(); }
    }}>
      <DialogHeader>
        <DialogTitle className="break-words">{selected?.label || account?.name || "Account details"}</DialogTitle>
        <DialogDescription className="break-words">{account?.email || "Review account access and subscription details."}</DialogDescription>
      </DialogHeader>
      {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !account ? <Pending /> : change ? (
        <form onSubmit={(event) => { event.preventDefault(); if (!mutation.isPending) mutation.mutate(change); }} className="space-y-4">
          <p className="text-sm text-slate-700">Confirm this change for <strong>{account.name}</strong>.</p>
          {"status" in change && <>
            {change.status === "suspended" && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              This ends the user’s sessions. If the account has a paid subscription, billing continues in Paystack.
            </p>}
            <label className="block space-y-1 text-sm font-medium">
              <span>Reason</span>
              <textarea className={fieldClass + " min-h-24 py-2"} rows={3} maxLength={300} required value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
          </>}
          {mutation.error && <ErrorNotice error={mutation.error} />}
          <DialogFooter>
            <button type="button" className={buttonClass} disabled={mutation.isPending} onClick={cancelChange}>Back</button>
            <button type="submit" className={action === "suspend" ? "dc-button admin-danger-button" : "dc-button"} disabled={mutation.isPending || ("status" in change && !reason.trim())}>
              {mutation.isPending ? "Saving…" : selected.label}
            </button>
          </DialogFooter>
        </form>
      ) : <>
        <dl className="admin-detail-grid">
          <div><dt className="text-slate-600">Role</dt><dd>{labels[account.role]}</dd></div>
          <div><dt className="text-slate-600">Account status</dt><dd><Status value={account.status} /></dd></div>
          <div><dt className="text-slate-600">Plan</dt><dd>{labels[account.plan]}{account.membership && ` · ${account.membership}`}</dd></div>
          <div><dt className="text-slate-600">Billing status</dt><dd>{labels[account.billingStatus]}</dd></div>
          <div><dt className="text-slate-600">Joined</dt><dd>{date.format(new Date(account.createdAt))}</dd></div>
          {account.paidThrough && <div><dt className="text-slate-600">Paid through</dt><dd>{date.format(new Date(account.paidThrough))}</dd></div>}
        </dl>
        {action && available && !selected && <p role="status" className="text-sm text-slate-600">That action is no longer available for this account.</p>}
        {actions.length > 0 && <div className="admin-dialog-actions">
          <h3>Account actions</h3>
          {!available && <AccountActionsNotice />}
          <div>
            {actions.map((next) => {
              const { label, icon: Icon } = accountActions[next];
              return <button key={next} type="button" className={buttonClass} disabled={!available} onClick={() => setAction(next)}>
                <Icon size={16} aria-hidden />{label}
              </button>;
            })}
          </div>
        </div>}
      </>}
    </DialogContent>
  </Dialog>;
}

function Subscriptions({ userId }: { userId: string }) {
  const { params, filters, set } = useListFilters(["plan", "status"]);
  const query = useAdminQuery(userId, "subscriptions", (signal) => adminService.subscriptions(filters, signal), filters.toString());
  return <section className={panelClass} aria-label="Subscription directory">
    <div className="admin-toolbar admin-subscription-toolbar">
      <Filter label="Plan" value={params.get("plan") ?? ""} options={["pro", "enterprise"]} onChange={(value) => set("plan", value)} />
      <Filter label="Billing status" value={params.get("status") ?? ""} options={[...billingStatuses]} onChange={(value) => set("status", value)} />
    </div>
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !query.data ? <Pending /> : <>
      {query.data.items.length === 0 ? <Empty>No subscriptions found.</Empty> :
        <table className="admin-table admin-billing-table" aria-label="Subscriptions" role="table">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">Account owner</th><th scope="col" role="columnheader">Plan</th>
            <th scope="col" role="columnheader">Billing status</th><th scope="col" role="columnheader" className="admin-amount">Amount</th>
            <th scope="col" role="columnheader">Paid through</th>
          </tr></thead>
          <tbody role="rowgroup">
            {query.data.items.map((item) => <tr key={item.id} role="row">
              <td role="cell">{item.owner ?
                <Link to={`/admin/users?id=${item.id}`} className="admin-owner-link"><AccountIdentity {...item.owner} /></Link> :
                <p>Account unavailable</p>}</td>
              <td role="cell"><span className="admin-mobile-label" aria-hidden>Plan</span><p className="admin-cell-title">{labels[item.plan]}</p>
                {item.plan === "enterprise" && <p className="admin-cell-note">{item.seats} additional members</p>}</td>
              <td role="cell"><span className="admin-mobile-label" aria-hidden>Billing status</span><Status value={item.status} /></td>
              <td role="cell" className="admin-amount"><span className="admin-mobile-label" aria-hidden>Amount</span>
                <p className="admin-cell-title">{formatNaira(item.amount)}</p></td>
              <td role="cell"><span className="admin-mobile-label" aria-hidden>Paid through</span>
                <time dateTime={item.paidThrough}>{date.format(new Date(item.paidThrough))}</time></td>
            </tr>)}
          </tbody>
        </table>}
      <PageControls {...query.data} setPage={(page) => set("page", String(page))} />
    </>}
  </section>;
}

function Audit({ userId }: { userId: string }) {
  const { filters, set } = useListFilters([]);
  const query = useAdminQuery(userId, "audit", (signal) => adminService.audit(filters, signal), filters.toString());
  return <section className={panelClass} aria-label="Audit activity">
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !query.data ? <Pending /> : <>
      <div className="admin-records">
        {query.data.items.length === 0 && <Empty>No admin changes recorded.</Empty>}
        {query.data.items.map((event) => <div key={event.id} className="admin-record admin-audit-record">
          <span className="admin-avatar" aria-hidden><ClipboardList size={18} /></span>
          <div className="min-w-0 break-words">
            <p><strong>{event.actorName}</strong> changed {event.targetName}’s {event.action === "role" ? "role" : "account status"}</p>
            <p className="admin-audit-change"><span>{labels[event.before]}</span><ArrowRight size={14} aria-label="to" /><span>{labels[event.after]}</span></p>
            {event.reason && <p className="mt-1 text-slate-600">{event.reason}</p>}
          </div>
          <div className="text-slate-600">
            <time dateTime={event.createdAt}>{dateTime.format(new Date(event.createdAt))} WAT</time>
            {event.email && <p className="mt-1">Promotion email <Status value={event.email.state} />{event.email.attempts > 0 && ` · ${event.email.attempts} attempts`}</p>}
          </div>
        </div>)}
      </div>
      <PageControls {...query.data} setPage={(page) => set("page", String(page))} />
    </>}
  </section>;
}

function Feedback({ userId }: { userId: string }) {
  const { params, filters, set } = useListFilters(["search", "type"]);
  const search = params.get("search") ?? "";
  const [draft, setDraft] = useState(search);
  useEffect(() => { setDraft(search); }, [search]);
  const query = useAdminQuery(userId, "feedback", (signal) => adminService.feedback(filters, signal), filters.toString());
  return <section className={panelClass} aria-label="Feedback inbox">
    <div className="admin-toolbar admin-feedback-toolbar">
      <form className="space-y-1 text-sm font-medium" onSubmit={(event) => { event.preventDefault(); set("search", draft.trim()); }}>
        <label htmlFor="feedback-search">Search senders</label>
        <div className="admin-search">
          <Search size={16} aria-hidden />
          <input className={fieldClass} id="feedback-search" type="search" placeholder="Name or email" maxLength={100}
            value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button className={buttonClass} type="submit">Search</button>
        </div>
      </form>
      <Filter label="Feedback type" value={params.get("type") ?? ""} options={["complaint", "suggestion"]} onChange={(value) => set("type", value)} />
    </div>
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !query.data ? <Pending /> : <>
      <div className="admin-records">
        {query.data.items.length === 0 && <Empty>No feedback found.</Empty>}
        {query.data.items.map((item) => <article key={item.id} className="admin-record admin-feedback-record">
          <AccountIdentity name={item.name} email={item.email} />
          <p className="admin-feedback-meta">
            <span className="admin-feedback-kind" data-kind={item.type}>{labels[item.type]}</span>
            <time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>
          </p>
          <details className="admin-feedback-message">
            <summary>Read message <ChevronDown size={15} aria-hidden /></summary>
            <p>{item.message}</p>
          </details>
        </article>)}
      </div>
      <PageControls {...query.data} setPage={(page) => set("page", String(page))} />
    </>}
  </section>;
}

function timestamp(value?: string | null) {
  return value ? dateTime.format(new Date(value)) + " WAT" : "—";
}

function PendingUsers({ userId }: { userId: string }) {
  const { params, filters, set } = useListFilters(["search"]);
  const search = params.get("search") ?? "";
  const [draft, setDraft] = useState(search);
  const [recipient, setRecipient] = useState<PendingSignup>();
  useEffect(() => { setDraft(search); }, [search]);
  const query = useAdminQuery(userId, "pending-users", (signal) => adminService.pendingUsers(filters, signal), filters.toString());

  function searchSignups(event: FormEvent) {
    event.preventDefault();
    set("search", draft.trim());
  }

  return <section className={panelClass} aria-label="Pending signups">
    <div className="admin-toolbar">
      <form onSubmit={searchSignups} className="max-w-md space-y-1 text-sm font-medium text-slate-700">
        <label htmlFor="pending-user-search">Search pending users</label>
        <div className="admin-search">
          <Search size={16} aria-hidden />
          <input id="pending-user-search" type="search" placeholder="Name or email" className={fieldClass} maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className={buttonClass}>Search</button>
        </div>
      </form>
    </div>
    {query.error ? <ErrorNotice error={query.error} retry={query.refetch} /> : !query.data ? <Pending /> : <>
      <div className="admin-records">
        {query.data.items.length === 0 && <Empty>No pending signups found.</Empty>}
        {query.data.items.map((account) => <article key={account.id} className="admin-record admin-pending-record">
          <div className="min-w-0 break-words">
            <AccountIdentity name={account.name} email={account.email} />
            {account.country && <p className="admin-cell-note mt-2">{account.country}</p>}
            <p className="mt-2 text-sm">{account.suspended ? <Status value="suspended" /> : account.ownerSetup ? "Super Admin verification" : "Awaiting email verification"}</p>
          </div>
          <dl className="min-w-0 space-y-1 text-slate-600">
            <div><dt className="font-medium text-slate-800">Signup started</dt><dd>{timestamp(account.createdAt)}</dd></div>
            <div><dt className="font-medium text-slate-800">Latest signup</dt><dd>{timestamp(account.lastSignupAt)}</dd></div>
            <div><dt className="font-medium text-slate-800">Last code requested</dt><dd>{timestamp(account.lastCodeAt)}</dd></div>
            <div><dt className="font-medium text-slate-800">Scheduled deletion</dt><dd>{timestamp(account.expiresAt)}</dd></div>
          </dl>
          <dl className="min-w-0 space-y-1 break-words text-slate-600">
            <div><dt className="font-medium text-slate-800">Automatic reminders</dt><dd>{count.format(account.remindersSent)} sent{account.reminderStatus === "failed" && " · Last attempt failed"}</dd></div>
            <div><dt className="font-medium text-slate-800">Last reminder</dt><dd>{timestamp(account.lastReminderAt)}</dd></div>
            <div><dt className="font-medium text-slate-800">Next reminder</dt><dd>{account.remindersStoppedAt ? "Opted out" : timestamp(account.nextReminderAt)}</dd></div>
            {account.lastAdminEmailStatus && <div><dt className="font-medium text-slate-800">Last admin email</dt>
              <dd>{labels[account.lastAdminEmailStatus]} by {account.lastAdminEmailBy} · {timestamp(account.lastAdminEmailAt)}</dd>
            </div>}
          </dl>
          <button type="button" className={buttonClass + " self-start justify-self-start"} disabled={account.suspended || Date.parse(account.expiresAt) <= Date.now()}
            aria-label={`Email ${account.name}`} onClick={() => setRecipient(account)}><Mail size={16} aria-hidden />Email user</button>
        </article>)}
      </div>
      <PageControls {...query.data} setPage={(page) => set("page", String(page))} />
    </>}
    {recipient && <PendingEmailDialog key={recipient.id} recipient={recipient} userId={userId} close={() => setRecipient(undefined)} />}
  </section>;
}

function PendingEmailDialog({ recipient, userId, close }: { recipient: PendingSignup; userId: string; close: () => void }) {
  const client = useQueryClient();
  const [subject, setSubject] = useState("Finish verifying your DocReshape account");
  const [message, setMessage] = useState("");
  const send = useMutation({
    mutationFn: () => adminService.emailPendingUser(recipient.id, subject.trim(), message.trim()),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin", userId, "pending-users"] });
      toast({ title: "Email sent", variant: "success" });
      close();
    },
    onError: () => { void client.invalidateQueries({ queryKey: ["admin", userId, "pending-users"] }); },
  });
  return <Dialog open onOpenChange={(open) => { if (!open && !send.isPending) close(); }}>
    <DialogContent className="admin-dialog max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Email pending user</DialogTitle>
        <DialogDescription className="break-words">To {recipient.email}</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!send.isPending) send.mutate(); }}>
        <label className="block space-y-1 text-sm font-medium"><span>Subject</span>
          <input className={fieldClass} required maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm font-medium"><span>Message</span>
          <textarea className={fieldClass + " min-h-32 py-2"} required maxLength={1500} value={message} onChange={(event) => setMessage(event.target.value)} />
        </label>
        {send.error && <ErrorNotice error={send.error} />}
        <DialogFooter>
          <button type="button" className={buttonClass} disabled={send.isPending} onClick={close}>Cancel</button>
          <button type="submit" className="dc-button" disabled={send.isPending || !subject.trim() || !message.trim()}>
            {send.isPending ? "Sending…" : "Send email"}
          </button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
export default function AdminPage({ userId, access, onLogout }: { userId: string; access: AdminAccess; onLogout: (trigger: HTMLButtonElement) => void }) {
  const { pathname } = useLocation();
  const tabs = adminTabs.filter((tab) => !tab.restricted || access === "super_admin");
  const current = tabs.find((tab) => tab.to === pathname.toLowerCase().replace(/\/+$/, ""));
  return <div className="admin-shell">
    <header className="admin-header">
      <div className="admin-header-inner">
        <Link to="/admin" className="admin-brand" aria-label="DocReshape admin overview">
          <span className="admin-brand-mark"><FileText size={19} aria-hidden /></span>
          <span><strong>DocReshape</strong><small>Admin workspace</small></span>
        </Link>
        <div className="admin-header-actions">
          <span className="admin-role"><ShieldCheck size={15} aria-hidden />{labels[access]}</span>
          <Link to="/convert" className="admin-back" aria-label="Back to converter" title="Back to converter"><ArrowLeft size={17} aria-hidden /><span>Converter</span></Link>
          <button type="button" onClick={(event) => onLogout(event.currentTarget)} aria-label="Sign out" title="Sign out"><LogOut size={17} aria-hidden /><span>Sign out</span></button>
        </div>
      </div>
      <div className="admin-nav-strip">
        <nav aria-label="Admin navigation" className="admin-nav">
          {tabs.map(({ title, to, icon: Icon, compactTitle }) => <NavLink key={to} to={to} aria-label={title} end>
            <Icon size={17} aria-hidden />
            <span className={compactTitle ? "admin-nav-wide-label" : undefined}>{title}</span>
            {compactTitle && <span className="admin-nav-compact-label" aria-hidden>{compactTitle}</span>}
          </NavLink>)}
        </nav>
      </div>
    </header>
    <div className="admin-content">
      {current?.to !== "/admin" && current?.to !== "/admin/revenue" &&
        <header className="admin-page-heading">
          <h1>{current?.title ?? "Admin page unavailable"}</h1>
          {current?.to === "/admin/pending-users" && <p>Signups awaiting email verification are kept for 60 days.</p>}
        </header>}
      <Routes>
        <Route index element={<Overview userId={userId} />} />
        <Route path="users" element={<Users userId={userId} access={access} />} />
        <Route path="pending-users" element={<PendingUsers userId={userId} />} />
        <Route path="subscriptions" element={<Subscriptions userId={userId} />} />
        {access === "super_admin" && <Route path="revenue" element={<Revenue userId={userId} />} />}
        <Route path="feedback" element={<Feedback userId={userId} />} />
        {access === "super_admin" && <Route path="audit" element={<Audit userId={userId} />} />}
        <Route path="*" element={<Link className="admin-inline-link" to="/admin">Back to Overview <ArrowRight size={16} aria-hidden /></Link>} />
      </Routes>
    </div>
  </div>;
}
