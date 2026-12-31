import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { STATUS_LABEL, trailerHeading, type Trailer, type TrailerStatus } from "@/lib/catalog";
import { formatMoney, formatPct, marginTone } from "@/lib/money";
import { cn } from "@/components/ui";

export function StatusBadge({ status }: { status: TrailerStatus }) {
  const tone =
    status === "sold"
      ? "bg-paper-2 text-ink-soft"
      : status === "reserved"
        ? "bg-rust-soft text-rust"
        : "bg-pine text-card";
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold", tone)}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function MoneyFigure({
  label,
  cents,
  tone,
  hint,
}: {
  label: string;
  cents: number;
  tone?: string;
  hint?: string | null;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-ink-faint">{label}</dt>
      <dd className={cn("mt-1 truncate text-sm font-semibold tabular-nums", tone ?? "text-ink")}>
        {formatMoney(cents)}
      </dd>
      {hint ? <dd className="text-xs text-ink-faint tabular-nums">{hint}</dd> : null}
    </div>
  );
}

export function MarginFigure({ cost, price, label = "Margin" }: { cost: number; price: number; label?: string }) {
  const margin = price - cost;
  return <MoneyFigure label={label} cents={margin} tone={marginTone(margin)} hint={formatPct(margin, cost)} />;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-card px-6 py-12 text-center">
      <h2 className="font-display text-2xl tracking-tight text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft">{body}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function TrailerIdentity({ trailer }: { trailer: Trailer }) {
  const meta = [trailer.trailerType, trailer.sizeLabel, trailer.condition === "new" ? "New" : "Used"]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={trailer.status} />
        <span className="text-xs font-medium text-ink-faint">{meta}</span>
      </div>
      <h3 className="mt-2 truncate text-lg font-semibold tracking-tight text-ink">{trailerHeading(trailer)}</h3>
      <p className="mt-1 font-mono text-xs tracking-wide break-all text-ink-soft">{trailer.vin}</p>
    </div>
  );
}

export function YardLink({ trailer }: { trailer: Trailer }) {
  const price = trailer.status === "sold" ? (trailer.soldPriceCents ?? trailer.salePriceCents) : trailer.salePriceCents;
  return (
    <Link
      to="/trailers"
      search={{ q: trailer.vin, status: "all", type: "all" }}
      className="block rounded-xl border border-line bg-card p-4 transition-colors duration-150 hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <TrailerIdentity trailer={trailer} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <MoneyFigure label="Cost" cents={trailer.costCents} />
        <MoneyFigure label={trailer.status === "sold" ? "Sold for" : "Sale price"} cents={price} />
        <MarginFigure cost={trailer.costCents} price={price} />
      </dl>
    </Link>
  );
}
