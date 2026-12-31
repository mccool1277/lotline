import { createFileRoute, useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { type Trailer, type TrailerDraft } from "@/lib/catalog";
import {
  createTrailer,
  deleteTrailer,
  listTrailers,
  returnTrailer,
  sellTrailer,
  updateTrailer,
} from "@/lib/inventory.functions";
import { centsToInput, dollarsToCents, formatDate, todayISO } from "@/lib/money";
import { EmptyState, MarginFigure, MoneyFigure, TrailerIdentity } from "@/components/records";
import { TrailerForm } from "@/components/trailer-form";
import { Button, errorText, Field, FormError, Input, Menu, Modal, Select, cn, fieldClass } from "@/components/ui";

const trailerSearch = z.object({
  q: z.string().optional().default(""),
  status: z.enum(["all", "in_stock", "reserved", "sold"]).optional().default("in_stock"),
  type: z.string().optional().default("all"),
});

export const Route = createFileRoute("/trailers")({
  validateSearch: trailerSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listTrailers({ data: deps }),
  component: TrailersPage,
});

const FILTERS: { id: "in_stock" | "reserved" | "sold" | "all"; label: string }[] = [
  { id: "in_stock", label: "On hand" },
  { id: "reserved", label: "Reserved" },
  { id: "sold", label: "Sold" },
  { id: "all", label: "All" },
];

type Dialog =
  | null
  | { kind: "create" }
  | { kind: "edit"; trailer: Trailer }
  | { kind: "sell"; trailer: Trailer }
  | { kind: "return"; trailer: Trailer }
  | { kind: "remove"; trailer: Trailer };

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
      placeholder="Search VIN, make, model"
      aria-label="Search trailers"
      className={fieldClass}
      type="search"
    />
  );
}

function TrailersPage() {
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

  async function saveTrailer(draft: TrailerDraft) {
    if (dialog?.kind === "edit") {
      await updateTrailer({ data: { id: dialog.trailer.id, draft } });
      await router.invalidate();
      setDialog(null);
      return;
    }
    await createTrailer({ data: draft });
    await router.invalidate();
    await navigate({ search: { q: draft.vin, status: "all", type: "all" } });
    setDialog(null);
  }

  async function setStatus(trailer: Trailer, status: "in_stock" | "reserved") {
    await run(async () => {
      await updateTrailer({
        data: {
          id: trailer.id,
          draft: {
            vin: trailer.vin,
            trailerType: trailer.trailerType,
            year: trailer.year,
            make: trailer.make,
            model: trailer.model,
            sizeLabel: trailer.sizeLabel,
            condition: trailer.condition,
            status,
            costCents: trailer.costCents,
            salePriceCents: trailer.salePriceCents,
            notes: trailer.notes,
            acquiredOn: trailer.acquiredOn,
          },
        },
      });
    });
  }

  const types = data.types;
  const open = dialog !== null;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-ink-soft">Trailers</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight text-ink">VIN book</h1>
          <p className="mt-2 max-w-xl text-ink-soft">Each unit is one VIN. Cost is what you paid. Sale price is the tag.</p>
        </div>
        <Button onClick={() => setDialog({ kind: "create" })}>Add trailer</Button>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="sm:w-80">
            <SearchBox value={search.q} onChange={onSearch} />
          </div>
          <div className="sm:w-56">
            <Select
              aria-label="Trailer type"
              value={search.type}
              onChange={(event) => navigate({ search: (prev) => ({ ...prev, type: event.target.value }) })}
            >
              <option value="all">All types</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {FILTERS.map((filter) => {
            const active = search.status === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => navigate({ search: (prev) => ({ ...prev, status: filter.id }) })}
                className={cn(
                  "h-11 rounded-sm px-3 text-sm font-semibold tabular-nums",
                  active ? "bg-pine text-card" : "border border-line bg-card text-ink-soft",
                )}
              >
                {filter.label} {data.counts[filter.id]}
              </button>
            );
          })}
        </div>
      </div>

      {error && !dialog ? (
        <div className="mt-4">
          <FormError message={error} />
        </div>
      ) : null}

      <div className={cn("mt-4 flex flex-col gap-3", isLoading && "opacity-60")}>
        {data.rows.length === 0 ? (
          <EmptyState
            title="Nothing matches"
            body={
              search.q || search.type !== "all" || search.status !== "in_stock"
                ? "Try another VIN, type, or status."
                : "Add the first trailer on the lot. You’ll need a VIN, a type, what you paid, and the sale price."
            }
            action={
              <Button onClick={() => setDialog({ kind: "create" })}>Add trailer</Button>
            }
          />
        ) : (
          data.rows.map((trailer) => (
            <TrailerRow key={trailer.id} trailer={trailer} onOpen={setDialog} onStatus={setStatus} />
          ))
        )}
      </div>

      <Modal
        open={open && (dialog?.kind === "create" || dialog?.kind === "edit")}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={dialog?.kind === "edit" ? "Edit trailer" : "Add trailer"}
        description="VIN, type, what you paid, and the sale price."
      >
        <TrailerForm
          key={dialog?.kind === "edit" ? dialog.trailer.id : "new"}
          trailer={dialog?.kind === "edit" ? dialog.trailer : undefined}
          onSubmit={saveTrailer}
        />
      </Modal>

      <Modal
        open={dialog?.kind === "sell"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title="Record the sale"
        description="The price you actually got. Cost stays put so the margin is real."
      >
        {dialog?.kind === "sell" ? (
          <SellForm
            trailer={dialog.trailer}
            error={error}
            pending={pending}
            onSubmit={(soldPriceCents, soldOn) =>
              run(async () => {
                await sellTrailer({ data: { id: dialog.trailer.id, soldPriceCents, soldOn } });
              })
            }
          />
        ) : null}
      </Modal>

      <Modal
        open={dialog?.kind === "return" || dialog?.kind === "remove"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={dialog?.kind === "return" ? "Put it back on hand?" : "Remove this trailer?"}
        description={
          dialog?.kind === "return"
            ? "Booked margin for this VIN comes off the overview."
            : dialog?.kind === "remove" && dialog.trailer.status === "sold"
              ? "The VIN leaves the book, and its sale comes off booked margin."
              : "The VIN leaves the book. This does not record a sale."
        }
      >
        <FormError message={error} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={dialog?.kind === "remove" ? "danger" : "primary"}
            disabled={pending}
            onClick={() => {
              if (dialog?.kind === "return") {
                void run(async () => {
                  await returnTrailer({ data: { id: dialog.trailer.id } });
                });
              }
              if (dialog?.kind === "remove") {
                void run(async () => {
                  await deleteTrailer({ data: { id: dialog.trailer.id } });
                });
              }
            }}
          >
            {pending ? "Saving…" : dialog?.kind === "return" ? "Return to stock" : "Remove"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function TrailerRow({
  trailer,
  onOpen,
  onStatus,
}: {
  trailer: Trailer;
  onOpen: (dialog: Dialog) => void;
  onStatus: (trailer: Trailer, status: "in_stock" | "reserved") => void;
}) {
  const price =
    trailer.status === "sold" ? (trailer.soldPriceCents ?? trailer.salePriceCents) : trailer.salePriceCents;
  const priceLabel = trailer.status === "sold" ? "Sold for" : "Sale price";
  return (
    <article className="rounded-xl border border-line bg-card p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0 lg:flex-1">
          <TrailerIdentity trailer={trailer} />
          {trailer.notes ? <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{trailer.notes}</p> : null}
          <p className="mt-2 text-xs text-ink-faint">
            {trailer.acquiredOn ? `Acquired ${formatDate(trailer.acquiredOn)}` : "No acquire date"}
            {trailer.soldOn ? ` · Sold ${formatDate(trailer.soldOn)}` : ""}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-3 lg:w-80">
          <MoneyFigure label="Cost" cents={trailer.costCents} />
          <MoneyFigure label={priceLabel} cents={price} />
          <MarginFigure cost={trailer.costCents} price={price} />
        </dl>
        <div className="flex flex-wrap gap-2 lg:justify-end">
          <Button variant="secondary" onClick={() => onOpen({ kind: "edit", trailer })}>
            Edit
          </Button>
          {trailer.status === "sold" ? (
            <Button onClick={() => onOpen({ kind: "return", trailer })}>Return</Button>
          ) : (
            <Button onClick={() => onOpen({ kind: "sell", trailer })}>Sell</Button>
          )}
          <Menu
            label={`More actions for ${trailer.vin}`}
            items={
              trailer.status === "sold"
                ? [{ label: "Remove", tone: "danger", onSelect: () => onOpen({ kind: "remove", trailer }) }]
                : [
                    {
                      label: trailer.status === "reserved" ? "Release hold" : "Mark reserved",
                      onSelect: () =>
                        onStatus(trailer, trailer.status === "reserved" ? "in_stock" : "reserved"),
                    },
                    { label: "Remove", tone: "danger", onSelect: () => onOpen({ kind: "remove", trailer }) },
                  ]
            }
          />
        </div>
      </div>
    </article>
  );
}

function SellForm({
  trailer,
  error,
  pending,
  onSubmit,
}: {
  trailer: Trailer;
  error: string | null;
  pending: boolean;
  onSubmit: (soldPriceCents: number, soldOn: string) => void;
}) {
  const [price, setPrice] = useState(centsToInput(trailer.salePriceCents));
  const [soldOn, setSoldOn] = useState(todayISO());
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const cents = dollarsToCents(price);
        if (cents === null) {
          setLocalError("Enter the price you sold it for.");
          return;
        }
        if (!soldOn) {
          setLocalError("Pick the day it sold.");
          return;
        }
        setLocalError(null);
        onSubmit(cents, soldOn);
      }}
    >
      <Field label="Sold for" hint={`Tag price is ${centsToInput(trailer.salePriceCents)}. Cost was ${centsToInput(trailer.costCents)}.`}>
        <Input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} autoFocus />
      </Field>
      <Field label="Sold on">
        <Input type="date" value={soldOn} onChange={(event) => setSoldOn(event.target.value)} />
      </Field>
      <p className="text-sm text-ink-faint">It leaves the yard and the margin is booked.</p>
      <FormError message={localError ?? error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Record sale"}
        </Button>
      </div>
    </form>
  );
}
