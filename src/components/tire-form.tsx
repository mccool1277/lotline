import { useId, useState, type FormEvent } from "react";
import { BOLT_PATTERNS, LOAD_RANGES, TIRE_SIZES, type Tire, type TireDraft } from "@/lib/catalog";
import { centsToInput, dollarsToCents } from "@/lib/money";
import { Button, errorText, Field, FormError, Input, Textarea } from "@/components/ui";

function readMoney(raw: string, label: string): number {
  const cents = dollarsToCents(raw);
  if (cents === null) throw new Error(`${label} needs a dollar amount, like 94.99.`);
  return cents;
}

function readQty(raw: string): number {
  if (!/^\d+$/.test(raw.trim())) throw new Error("Quantity needs a whole number.");
  const n = Number(raw.trim());
  if (n > 9999) throw new Error("Quantity stays under 9,999.");
  return n;
}

export function TireForm({
  tire,
  siblings,
  onSubmit,
}: {
  tire?: Tire;
  siblings: Tire[];
  onSubmit: (draft: TireDraft) => Promise<void>;
}) {
  const sizeId = useId();
  const boltId = useId();
  const [sizeLabel, setSizeLabel] = useState(tire?.sizeLabel ?? "");
  const [boltPattern, setBoltPattern] = useState(tire?.boltPattern ?? "");
  const [brand, setBrand] = useState(tire?.brand ?? "");
  const [loadRange, setLoadRange] = useState(tire?.loadRange ?? "");
  const [quantity, setQuantity] = useState(tire ? String(tire.quantity) : "");
  const [cost, setCost] = useState(tire ? centsToInput(tire.unitCostCents) : "");
  const [sale, setSale] = useState(tire ? centsToInput(tire.unitSaleCents) : "");
  const [notes, setNotes] = useState(tire?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const match = siblings.find(
    (row) =>
      row.id !== tire?.id &&
      row.sizeLabel.toLowerCase() === sizeLabel.trim().toLowerCase() &&
      row.boltPattern.toLowerCase() === boltPattern.trim().toLowerCase() &&
      row.brand.toLowerCase() === brand.trim().toLowerCase(),
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await onSubmit({
        sizeLabel,
        boltPattern,
        brand,
        loadRange,
        quantity: readQty(quantity),
        unitCostCents: readMoney(cost, "Unit cost"),
        unitSaleCents: readMoney(sale, "Sale price"),
        notes,
      });
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Field label="Size" hint="ST205/75R15, 4.80-12, and so on.">
        <Input
          list={sizeId}
          value={sizeLabel}
          onChange={(e) => setSizeLabel(e.target.value)}
          autoComplete="off"
          required
          autoFocus
        />
        <datalist id={sizeId}>
          {TIRE_SIZES.map((size) => (
            <option key={size} value={size} />
          ))}
        </datalist>
      </Field>
      <Field label="Bolt pattern" hint={'How the wheel bolts up. Example: 5 on 4.5"'}>
        <Input
          list={boltId}
          value={boltPattern}
          onChange={(e) => setBoltPattern(e.target.value)}
          autoComplete="off"
          required
        />
        <datalist id={boltId}>
          {BOLT_PATTERNS.map((pattern) => (
            <option key={pattern} value={pattern} />
          ))}
        </datalist>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Brand">
          <Input value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <Field label="Load range">
          <Input list={`${sizeId}-load`} value={loadRange} onChange={(e) => setLoadRange(e.target.value)} />
          <datalist id={`${sizeId}-load`}>
            {LOAD_RANGES.map((range) => (
              <option key={range} value={range} />
            ))}
          </datalist>
        </Field>
        <Field label="On hand">
          <Input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Unit cost" hint="What you paid per tire.">
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Sale price" hint="What you charge per tire.">
          <Input inputMode="decimal" value={sale} onChange={(e) => setSale(e.target.value)} placeholder="0.00" />
        </Field>
      </div>
      {match ? (
        <p className="text-sm text-ink-soft">
          You already stock this size, bolt pattern, and brand. Add quantity on that line if the cost is the same.
        </p>
      ) : null}
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} />
      </Field>
      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : tire ? "Save changes" : "Add tire stock"}
        </Button>
      </div>
    </form>
  );
}

export function QtyPriceForm({
  submitLabel,
  quantityLabel,
  priceLabel,
  priceHint,
  defaultPrice,
  showPrice,
  maxQty,
  onSubmit,
}: {
  submitLabel: string;
  quantityLabel: string;
  priceLabel?: string;
  priceHint?: string;
  defaultPrice?: string;
  showPrice: boolean;
  maxQty?: number;
  onSubmit: (values: { quantity: number; priceCents: number | null }) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState(defaultPrice ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const qty = readQty(quantity);
      if (qty < 1) throw new Error("Enter at least 1.");
      if (maxQty !== undefined && qty > maxQty) throw new Error(`Only ${maxQty} on hand.`);
      const trimmed = price.trim();
      const priceCents = showPrice
        ? readMoney(price, priceLabel ?? "Price")
        : trimmed
          ? readMoney(price, "Unit cost")
          : null;
      await onSubmit({ quantity: qty, priceCents });
    } catch (err) {
      setError(errorText(err));
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Field label={quantityLabel}>
        <Input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} autoFocus />
      </Field>
      {showPrice ? (
        <Field label={priceLabel ?? "Price"} hint={priceHint}>
          <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
        </Field>
      ) : (
        <Field label="New unit cost" hint="Leave blank to keep the current cost.">
          <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Optional" />
        </Field>
      )}
      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
