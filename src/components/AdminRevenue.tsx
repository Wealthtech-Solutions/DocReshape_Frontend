import { useRef, useState, type KeyboardEvent } from "react";
import { CircleAlert, CreditCard } from "lucide-react";
import type { AdminRevenueReport } from "@/services/adminService";
import "./admin-revenue.css";

export const revenuePeriods = [7, 30, 90] as const;
const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const compactMoney = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", notation: "compact", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("en-NG");
const percent = new Intl.NumberFormat("en-NG", { style: "percent", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const amount = (minor: number) => money.format(minor / 100);
const formatDate = (date: string) => shortDate.format(Date.parse(date));
const bucketLabel = (bucket: AdminRevenueReport["trend"][number]) =>
  bucket.start === bucket.end ? formatDate(bucket.start) : `${formatDate(bucket.start)} – ${formatDate(bucket.end)}`;

function RevenueTrend({ report }: { report: AdminRevenueReport }) {
  const { trend, bucketDays } = report;
  const peak = Math.max(0, ...trend.map((bucket) => bucket.grossMinor));
  const [activeIndex, setActiveIndex] = useState(() => trend.reduce((latest, bucket, index) => bucket.grossMinor > 0 ? index : latest, 0));
  const bars = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = trend[activeIndex];

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: trend.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    bars.current[Math.min(trend.length - 1, Math.max(0, next))]?.focus();
  }

  return <section className="admin-revenue-panel" aria-labelledby="revenue-trend-heading">
    <div className="admin-revenue-section">
      <div><h2 id="revenue-trend-heading">Revenue over time</h2><p>{bucketDays === 1 ? "Daily totals" : "7-day totals"} · West Africa Time</p></div>
      {peak > 0 && <div className="admin-revenue-selection"><span>{bucketLabel(selected)}</span><strong>{amount(selected.grossMinor)}</strong></div>}
    </div>
    {peak === 0 ? <div className="admin-revenue-empty">
      <CreditCard size={23} aria-hidden />
      <p>No payments with recorded amounts in this period.</p>
    </div> : <div className="admin-revenue-chart" role="group" aria-label="Gross revenue. Use the arrow keys to move between periods.">
      <div className="admin-revenue-scale" aria-hidden>
        {[peak, peak / 2, 0].map((tick) => <span key={tick}>{compactMoney.format(tick / 100)}</span>)}
      </div>
      <div className="admin-revenue-plot" style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
        {trend.map((bucket, index) => <button key={bucket.start} type="button"
          ref={(bar) => { bars.current[index] = bar; }}
          tabIndex={index === activeIndex ? 0 : -1}
          aria-pressed={index === activeIndex}
          aria-label={`${bucketLabel(bucket)}, ${amount(bucket.grossMinor)}`}
          onFocus={() => setActiveIndex(index)}
          onPointerEnter={() => setActiveIndex(index)}
          onClick={() => setActiveIndex(index)}
          onKeyDown={(event) => move(event, index)}>
          <span aria-hidden style={{ height: `${bucket.grossMinor / peak * 100}%` }} />
        </button>)}
      </div>
      <div className="admin-revenue-dates" aria-hidden>
        <span>{formatDate(report.start)}</span><span>{formatDate(report.end)}</span>
      </div>
    </div>}
  </section>;
}

export function RevenueReport({ report }: { report: AdminRevenueReport }) {
  const { current, previous } = report;
  const knownPayments = current.payments - current.missingAmounts;
  const comparison = current.missingAmounts || previous.missingAmounts ? "Comparison unavailable for incomplete payment records" :
    previous.grossMinor === 0 ? `Previous ${report.days} days: ${amount(0)}` :
      `${current.grossMinor >= previous.grossMinor ? "+" : "−"}${percent.format(Math.abs(current.grossMinor / previous.grossMinor - 1))} vs previous ${report.days} days`;
  return <>
    <div className="admin-revenue-summary">
      <section className="admin-revenue-total" aria-label="Gross revenue">
        <span>Gross revenue</span><strong>{amount(current.grossMinor)}</strong>
        <span>{comparison}</span>
      </section>
      <section aria-label="Confirmed payments">
        <span>Confirmed payments</span><strong>{number.format(current.payments)}</strong>
        <span>{formatDate(report.start)} – {longDate.format(Date.parse(report.end))}</span>
      </section>
      <section aria-label="Average payment">
        <span>Average payment</span><strong>{knownPayments ? amount(current.grossMinor / knownPayments) : "—"}</strong>
        <span>{knownPayments ? "For payments with recorded amounts" : "No recorded amounts"}</span>
      </section>
    </div>
    {current.missingAmounts > 0 && <div className="admin-revenue-notice">
      <CircleAlert size={18} aria-hidden />
      <p>{number.format(current.missingAmounts)} older {current.missingAmounts === 1 ? "payment is" : "payments are"} missing an amount. Revenue totals include payments with recorded amounts.</p>
    </div>}
    <RevenueTrend report={report} />
    <section className="admin-revenue-panel" aria-labelledby="revenue-plans-heading">
      <div className="admin-revenue-section"><div><h2 id="revenue-plans-heading">Revenue by plan</h2><p>Gross totals before Paystack fees and refunds</p></div></div>
      <table className="admin-revenue-table" aria-labelledby="revenue-plans-heading">
        <thead><tr><th scope="col">Plan</th><th scope="col">Payments</th><th scope="col">Gross revenue</th><th scope="col">Share</th></tr></thead>
        <tbody>
          {report.plans.map(({ plan, payments, grossMinor }) => <tr key={plan}>
            <th scope="row">{plan === "pro" ? "Pro" : "Enterprise"}</th>
            <td>{number.format(payments)}</td>
            <td>{amount(grossMinor)}</td>
            <td>{current.grossMinor ? percent.format(grossMinor / current.grossMinor) : "—"}</td>
          </tr>)}
        </tbody>
      </table>
    </section>
  </>;
}
