import { createFileRoute, useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { units, type Tire, type TireDraft } from "@/lib/catalog";
import {
  createTire,
  deleteTire,
  listTires,
  receiveTires,
  sellTires,
  updateTire,
} from "@/lib/inventory.functions";
import { centsToInput, formatMoney, todayISO } from "@/lib/money";
import { EmptyState, MarginFigure, MoneyFigure } from "@/components/records";
import { QtyPriceForm, TireForm } from "@/components/tire-form";
import { Button, errorText, FormError, Menu, Modal, Select, cn, fieldClass } from "@/components/ui";

const tireSearch = z.object({
  q: z.string().optional().default(""),
  bolt: z.string().optional().default("all"),
});

export const Route = createFileRoute("/tires")({
  validateSearch: tireSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listTires({ data: deps }),
  component: TiresPage,
});

type Dialog =
  | null
  | { kind: "create" }
  | { kind: "edit"; tire: Tire }
  | { kind: "receive"; tire: Tire }
  | { kind: "sell"; tire: Tire }
  | { kind: "remove"; tire: Tire };

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const id = window.setTimeout(() => onChange(text), 250);
    return () => window.clearTimeout(id);
  }, [text, value, onChange]);
  return (
    <input
      value={text}
      onChange={(event) => setText(event.target.value)}
      placeholder="Search size, bolt pattern, brand"
      aria-label="Search tires"
      className={fieldClass}
      type="search"
    />
  );
}

function TiresPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const isLoading = useRouterState({ select: (state) => state.isLoading });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSearch = useCallback(
    (q: string) => {
      navigate({ search: (prev) => ({ ...prev, q }), replace: true });
    },
    [navigate],
  );

  function close() {
    if (pending) return;
    setError(null);
    setDialog(null);
  }

  async function run(task: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await task();
      await router.invalidate();
      setDialog(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  async function saveTire(draft: TireDraft) {
    if (dialog?.kind === "edit") {
      await updateTire({ data: { id: dialog.tire.id, draft } });
    } else {
      await createTire({ data: draft });
      await navigate({ search: { q: draft.sizeLabel, bolt: "all" } });
    }
    await router.invalidate();
    setDialog(null);
  }

  const groups: { pattern: string; rows: Tire[] }[] = [];
  for (const tire of data.rows) {
    const last = groups[groups.length - 1];
    if (!last || last.pattern !== tire.boltPattern) groups.push({ pattern: tire.boltPattern, rows: [tire] });
    else last.rows.push(tire);
  }

  const margin = data.stock.askCents - data.stock.costCents;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-ink-soft">Tires</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight text-ink">Size and bolt pattern</h1>
          <p className="mt-2 max-w-xl text-ink-soft">
            Stock is counted by size and how the wheel bolts up. Unit cost is what you paid. Sale price is per tire.
          </p>
        </div>
        <Button onClick={() => setDialog({ kind: "create" })}>Add tire stock</Button>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <figure className="rounded-xl border border-line bg-card p-4">
          <figcaption className="text-xs font-semibold text-ink-faint">On hand</figcaption>
          <p className="mt-1 text-lg font-semibold tabular-nums">{units(data.stock.quantity, "tire")}</p>
        </figure>
        <figure className="rounded-xl border border-line bg-card p-4">
          <figcaption className="text-xs font-semibold text-ink-faint">At cost</figcaption>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(data.stock.costCents)}</p>
        </figure>
        <figure className="rounded-xl border border-line bg-card p-4">
          <figcaption className="text-xs font-semibold text-ink-faint">Margin at tag</figcaption>
          <p className={cn("mt-1 text-lg font-semibold tabular-nums", margin >= 0 ? "text-pine" : "text-rust")}>
            {formatMoney(margin)}
          </p>
        </figure>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="sm:w-80">
          <SearchBox value={search.q} onChange={onSearch} />
        </div>
        <div className="sm:w-56">
          <Select
            aria-label="Bolt pattern"
            value={search.bolt}
            onChange={(event) => navigate({ search: (prev) => ({ ...prev, bolt: event.target.value }) })}
          >
            <option value="all">All bolt patterns</option>
            {data.bolts.map((bolt) => (
              <option key={bolt} value={bolt}>
                {bolt}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className={cn("mt-6 flex flex-col gap-8", isLoading && "opacity-60")}>
        {groups.length === 0 ? (
          <EmptyState
            title="No tire stock"
            body="Add a size and bolt pattern, plus what you paid and what you sell each tire for."
            action={<Button onClick={() => setDialog({ kind: "create" })}>Add tire stock</Button>}
          />
        ) : (
          groups.map((group) => {
            const qty = group.rows.reduce((sum, row) => sum + row.quantity, 0);
            const cost = group.rows.reduce((sum, row) => sum + row.quantity * row.unitCostCents, 0);
            return (
              <section key={group.pattern}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-2xl tracking-tight">{group.pattern}</h2>
                  <p className="text-sm text-ink-faint tabular-nums">
                    {units(qty, "tire")} · {formatMoney(cost)} at cost
                  </p>
                </div>
                <div className="mt-3 flex flex-col gap-3">
                  {group.rows.map((tire) => (
                    <TireRow key={tire.id} tire={tire} onOpen={setDialog} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>

      <Modal
        open={dialog?.kind === "create" || dialog?.kind === "edit"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={dialog?.kind === "edit" ? "Edit tire stock" : "Add tire stock"}
        description="Size and bolt pattern are how you find them later."
      >
        <TireForm
          key={dialog?.kind === "edit" ? dialog.tire.id : "new"}
          tire={dialog?.kind === "edit" ? dialog.tire : undefined}
          siblings={data.rows}
          onSubmit={saveTire}
        />
      </Modal>

      <Modal
        open={dialog?.kind === "sell" || dialog?.kind === "receive"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={dialog?.kind === "sell" ? "Sell tires" : "Add a delivery"}
        description={
          dialog?.kind === "sell"
            ? "Pull them out of stock at the price you charged."
            : "Increase the count. Cost updates only if you enter a new one."
        }
      >
        {dialog?.kind === "sell" ? (
          <QtyPriceForm
            key={dialog.tire.id}
            submitLabel="Record sale"
            quantityLabel="How many"
            priceLabel="Sale price each"
            priceHint={`Tag price is ${centsToInput(dialog.tire.unitSaleCents)}. ${dialog.tire.quantity} on hand.`}
            defaultPrice={centsToInput(dialog.tire.unitSaleCents)}
            showPrice
            maxQty={dialog.tire.quantity}
            onSubmit={async ({ quantity, priceCents }) => {
              await sellTires({
                data: {
                  id: dialog.tire.id,
                  quantity,
                  unitPriceCents: priceCents ?? dialog.tire.unitSaleCents,
                  soldOn: todayISO(),
                },
              });
              await router.invalidate();
              setDialog(null);
            }}
          />
        ) : null}
        {dialog?.kind === "receive" ? (
          <QtyPriceForm
            key={`in-${dialog.tire.id}`}
            submitLabel="Add stock"
            quantityLabel="How many came in"
            showPrice={false}
            onSubmit={async ({ quantity, priceCents }) => {
              await receiveTires({
                data: { id: dialog.tire.id, quantity, unitCostCents: priceCents },
              });
              await router.invalidate();
              setDialog(null);
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={dialog?.kind === "remove"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title="Remove this stock line?"
        description="Past sales stay in the book. Only the quantity on hand goes away."
      >
        <FormError message={error} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={pending || dialog?.kind !== "remove"}
            onClick={() => {
              if (dialog?.kind !== "remove") return;
              void run(async () => {
                await deleteTire({ data: { id: dialog.tire.id } });
              });
            }}
          >
            {pending ? "Saving…" : "Remove"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function TireRow({ tire, onOpen }: { tire: Tire; onOpen: (dialog: Dialog) => void }) {
  const meta = [tire.brand, tire.loadRange ? `Load ${tire.loadRange}` : ""].filter(Boolean).join(" · ");
  const low = tire.quantity > 0 && tire.quantity <= 2;
  return (
    <article className="rounded-xl border border-line bg-card p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0 lg:flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {tire.quantity === 0 ? (
              <span className="inline-flex h-6 items-center rounded-full bg-paper-2 px-2 text-xs font-semibold text-ink-soft">
                Out
              </span>
            ) : null}
            {low ? (
              <span className="inline-flex h-6 items-center rounded-full bg-rust-soft px-2 text-xs font-semibold text-rust">
                Low
              </span>
            ) : null}
            {meta ? <span className="text-xs font-medium text-ink-faint">{meta}</span> : null}
          </div>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-ink">{tire.sizeLabel}</h3>
          <p className="mt-1 text-sm text-ink-soft">{tire.boltPattern}</p>
          {tire.notes ? <p className="mt-2 line-clamp-2 text-sm text-ink-faint">{tire.notes}</p> : null}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-96">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-ink-faint">On hand</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">{tire.quantity}</dd>
          </div>
          <MoneyFigure label="Unit cost" cents={tire.unitCostCents} />
          <MoneyFigure label="Sale price" cents={tire.unitSaleCents} />
          <MarginFigure cost={tire.unitCostCents} price={tire.unitSaleCents} />
        </dl>
        <div className="flex flex-wrap gap-2 lg:justify-end">
          <Button variant="secondary" onClick={() => onOpen({ kind: "edit", tire })}>
            Edit
          </Button>
          <Button onClick={() => onOpen({ kind: "sell", tire })} disabled={tire.quantity < 1}>
            Sell
          </Button>
          <Menu
            label={`More actions for ${tire.sizeLabel}`}
            items={[
              { label: "Add delivery", onSelect: () => onOpen({ kind: "receive", tire }) },
              { label: "Remove", tone: "danger", onSelect: () => onOpen({ kind: "remove", tire }) },
            ]}
          />
        </div>
      </div>
    </article>
  );
}
