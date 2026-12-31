import { Link, createFileRoute } from "@tanstack/react-router";
import { units } from "@/lib/catalog";
import { getOverview } from "@/lib/inventory.functions";
import { formatDate, formatMoney, formatPct, marginTone } from "@/lib/money";
import { YardLink } from "@/components/records";
import { cn } from "@/components/ui";

export const Route = createFileRoute("/")({
  loader: () => getOverview(),
  component: Overview,
});

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone?: string }) {
  return (
    <section className="rounded-xl border border-line bg-card p-4">
      <h2 className="text-sm font-semibold text-ink-soft">{label}</h2>
      <p className={cn("mt-2 font-display text-3xl leading-none tracking-tight tabular-nums", tone ?? "text-ink")}>
        {value}
      </p>
      <p className="mt-2 text-sm text-ink-faint">{note}</p>
    </section>
  );
}

function Overview() {
  const data = Route.useLoaderData();
  const openPct = formatPct(data.openMarginCents, data.costCents);
  const maxCost = Math.max(...data.types.map((row) => row.costCents), 1);

  return (
    <div>
      <p className="text-sm font-semibold text-ink-soft">Yard</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight text-ink">What's on the lot</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Cost you paid, the sale price on the tag, and the margin between them. Trailers are kept by VIN. Tires are
        kept by size and bolt pattern.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Tied up"
          value={formatMoney(data.costCents)}
          note={`${formatMoney(data.trailerCostCents)} in trailers · ${formatMoney(data.tireCostCents)} in tires`}
        />
        <Stat label="Sale value" value={formatMoney(data.askCents)} note="If everything sold at tag price" />
        <Stat
          label="Open margin"
          value={formatMoney(data.openMarginCents)}
          note={openPct ? `${openPct} above cost` : "No cost on the books yet"}
          tone={marginTone(data.openMarginCents)}
        />
        <Stat
          label="Booked margin"
          value={formatMoney(data.realizedMarginCents)}
          note={
            data.realizedRevenueCents > 0
              ? `${formatMoney(data.realizedRevenueCents)} sold`
              : "No sales recorded yet"
          }
          tone={marginTone(data.realizedMarginCents)}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-card p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl tracking-tight">Trailers by type</h2>
            <Link to="/trailers" className="text-sm font-semibold text-pine">
              Open book
            </Link>
          </div>
          {data.types.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">No trailers on hand.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {data.types.map((row) => (
                <li key={row.type}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold text-ink">{row.type}</span>
                    <span className="text-ink-faint tabular-nums">
                      {units(row.units, "unit")} · {formatMoney(row.costCents)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-2">
                    <div
                      className="h-full rounded-full bg-pine"
                      style={{ width: `${Math.max(8, Math.round((row.costCents / maxCost) * 100))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl tracking-tight">Tires by bolt pattern</h2>
            <Link to="/tires" className="text-sm font-semibold text-pine">
              Open stock
            </Link>
          </div>
          {data.bolts.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">No tire stock yet.</p>
          ) : (
            <ul className="mt-2">
              {data.bolts.map((row) => {
                const margin = row.askCents - row.costCents;
                return (
                  <li key={row.boltPattern} className="border-t border-line py-3 first:border-t-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold text-ink">{row.boltPattern}</p>
                      <p className="text-sm text-ink-faint tabular-nums">{units(row.quantity, "tire")}</p>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft tabular-nums">
                      {formatMoney(row.costCents)} cost
                      <span className="text-ink-faint"> · </span>
                      <span className={marginTone(margin)}>{formatMoney(margin)} margin at tag</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)]">
        <section>
          <h2 className="font-display text-2xl tracking-tight">Largest units on hand</h2>
          <div className="mt-3 flex flex-col gap-3">
            {data.yard.length === 0 ? (
              <p className="text-sm text-ink-soft">The yard is empty.</p>
            ) : (
              data.yard.map((trailer) => <YardLink key={trailer.id} trailer={trailer} />)
            )}
          </div>
        </section>
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="font-display text-2xl tracking-tight">Latest sales</h2>
          {data.recentSales.length === 0 ? (
            <p className="mt-4 text-sm text-ink-soft">Sales show up here once you record one.</p>
          ) : (
            <ul className="mt-2">
              {data.recentSales.map((sale) => {
                const margin = sale.quantity * (sale.unitPriceCents - sale.unitCostCents);
                return (
                  <li key={sale.id} className="border-t border-line py-3 first:border-t-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate font-semibold text-ink">{sale.label}</p>
                      <p className={cn("shrink-0 text-sm font-semibold tabular-nums", marginTone(margin))}>
                        {formatMoney(margin)}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-ink-faint">
                      {sale.kind === "tire" ? units(sale.quantity, "tire") : "Trailer"}
                      {sale.detail ? ` · ${sale.detail}` : ""} · {formatDate(sale.soldOn)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
