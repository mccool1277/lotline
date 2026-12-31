import { useState, type FormEvent } from "react";
import { TRAILER_TYPES, type Trailer, type TrailerDraft } from "@/lib/catalog";
import { centsToInput, dollarsToCents, todayISO } from "@/lib/money";
import { Button, errorText, Field, FormError, Input, Select, Textarea, cn } from "@/components/ui";

function readYear(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  if (!/^\d{4}$/.test(text)) throw new Error("Year should be four digits.");
  const year = Number(text);
  if (year < 1970 || year > 2100) throw new Error("Year looks off.");
  return year;
}

function readMoney(raw: string, label: string): number {
  const cents = dollarsToCents(raw);
  if (cents === null) throw new Error(`${label} needs a dollar amount, like 3495.00.`);
  return cents;
}

export function TrailerForm({
  trailer,
  onSubmit,
}: {
  trailer?: Trailer;
  onSubmit: (draft: TrailerDraft) => Promise<void>;
}) {
  const sold = trailer?.status === "sold";
  const [vin, setVin] = useState(trailer?.vin ?? "");
  const [trailerType, setTrailerType] = useState(trailer?.trailerType ?? "Utility");
  const [year, setYear] = useState(trailer?.year ? String(trailer.year) : "");
  const [make, setMake] = useState(trailer?.make ?? "");
  const [model, setModel] = useState(trailer?.model ?? "");
  const [sizeLabel, setSizeLabel] = useState(trailer?.sizeLabel ?? "");
  const [condition, setCondition] = useState<"new" | "used">(trailer?.condition ?? "used");
  const [status, setStatus] = useState<"in_stock" | "reserved">(
    trailer?.status === "reserved" ? "reserved" : "in_stock",
  );
  const [cost, setCost] = useState(trailer ? centsToInput(trailer.costCents) : "");
  const [sale, setSale] = useState(trailer ? centsToInput(trailer.salePriceCents) : "");
  const [acquiredOn, setAcquiredOn] = useState(trailer?.acquiredOn ?? todayISO());
  const [notes, setNotes] = useState(trailer?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const typeOptions = (TRAILER_TYPES as readonly string[]).includes(trailerType)
    ? [...TRAILER_TYPES]
    : [trailerType, ...TRAILER_TYPES];

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await onSubmit({
        vin,
        trailerType,
        year: readYear(year),
        make,
        model,
        sizeLabel,
        condition,
        status,
        costCents: readMoney(cost, "Cost"),
        salePriceCents: readMoney(sale, "Sale price"),
        notes,
        acquiredOn: acquiredOn || null,
      });
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Field label="VIN or serial" hint="5–17 letters and numbers. Spaces are removed.">
        <Input value={vin} onChange={(e) => setVin(e.target.value)} autoComplete="off" required autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <Select value={trailerType} onChange={(e) => setTrailerType(e.target.value)}>
            {typeOptions.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Size" hint="Optional. 7x16, 102x20, 18 ft.">
          <Input value={sizeLabel} onChange={(e) => setSizeLabel(e.target.value)} />
        </Field>
        <Field label="Year">
          <Input inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2024" />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-ink">Condition</span>
          <div className="grid h-11 grid-cols-2 gap-1 rounded-sm bg-paper p-1">
            {(["used", "new"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={condition === value}
                onClick={() => setCondition(value)}
                className={cn(
                  "rounded-xs text-sm font-semibold",
                  condition === value ? "bg-card text-ink" : "text-ink-soft",
                )}
              >
                {value === "new" ? "New" : "Used"}
              </button>
            ))}
          </div>
        </div>
        <Field label="Make">
          <Input value={make} onChange={(e) => setMake(e.target.value)} />
        </Field>
        <Field label="Model">
          <Input value={model} onChange={(e) => setModel(e.target.value)} />
        </Field>
        <Field label="Cost" hint="What you paid.">
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Sale price" hint="The price on the tag.">
          <Input inputMode="decimal" value={sale} onChange={(e) => setSale(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Acquired">
          <Input type="date" value={acquiredOn ?? ""} onChange={(e) => setAcquiredOn(e.target.value)} />
        </Field>
        {sold ? (
          <Field label="Status">
            <Input value="Sold" readOnly />
          </Field>
        ) : (
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as "in_stock" | "reserved")}>
              <option value="in_stock">On hand</option>
              <option value="reserved">Reserved</option>
            </Select>
          </Field>
        )}
      </div>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : trailer ? "Save changes" : "Add trailer"}
        </Button>
      </div>
    </form>
  );
}
