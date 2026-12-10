import { useRef } from "react";
import { ArrowLeftRight, ArrowUpRight, ChevronDown, CircleUserRound, Clock3, LockKeyhole } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import type { PaidPlan } from "@/services/billingService";
import { WorkspacePlanMark } from "./PaidWorkspace";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NavigationProps {
  isAuthenticated: boolean;
  canAdmin?: boolean;
  plan?: PaidPlan;
  onLogout: (trigger: HTMLButtonElement | null) => boolean;
}

export function Brand() {
  return (
    <Link to="/" className="dc-brand" aria-label="DocReshape home">
      <span className="dc-brand-mark"><ArrowLeftRight size={17} strokeWidth={2.4} aria-hidden /></span>
      DocReshape<span className="dc-brand-period" aria-hidden>.</span>
    </Link>
  );
}

export function Navigation({ isAuthenticated, canAdmin, plan, onLogout }: NavigationProps) {
  const accountButton = useRef<HTMLButtonElement>(null);
  const openingSignOut = useRef(false);
  return (
    <header className="dc-header">
      <div className="dc-container dc-header-inner">
        <Brand />
        <nav className="dc-nav" aria-label="Main navigation">
          <NavLink to="/convert"><ArrowLeftRight size={15} aria-hidden />Convert</NavLink>
          <NavLink to="/lock"><LockKeyhole size={15} aria-hidden />Lock</NavLink>
          {isAuthenticated && <NavLink to="/history"><Clock3 size={15} aria-hidden />History</NavLink>}
          <NavLink to="/pricing">Pricing</NavLink>
        </nav>
        <div className="dc-header-actions">
          {isAuthenticated && plan && <Link className="dc-header-plan" to="/profile#billing" aria-label={`${plan === "pro" ? "Pro" : "Enterprise"} plan and usage`}><WorkspacePlanMark plan={plan} /></Link>}
          {isAuthenticated ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button ref={accountButton} type="button" className="dc-account" aria-label="Account menu">
                  <CircleUserRound size={20} aria-hidden />
                  <span>Account</span>
                  <ChevronDown size={14} aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48" onCloseAutoFocus={(event) => {
                if (openingSignOut.current) event.preventDefault();
                openingSignOut.current = false;
              }}>
                <DropdownMenuItem asChild><Link to="/profile">Profile &amp; billing</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/support">Support</Link></DropdownMenuItem>
                {canAdmin && <DropdownMenuItem asChild><Link to="/admin">Admin</Link></DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => {
                  openingSignOut.current = onLogout(accountButton.current);
                }}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link className="dc-text-button" to="/signin">Sign in</Link>
              <Link className="dc-button dc-header-signup" to="/signup">Sign up <ArrowUpRight size={15} aria-hidden /></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
