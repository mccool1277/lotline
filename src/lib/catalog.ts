export const TRAILER_TYPES = [
  "Utility",
  "Enclosed cargo",
  "Dump",
  "Flatbed",
  "Car hauler",
  "Equipment",
  "Livestock",
  "Horse",
  "Gooseneck",
  "Boat",
  "Toy hauler",
  "Tilt deck",
  "Other",
] as const;

export const BOLT_PATTERNS = [
  '4 on 4"',
  '5 on 4.5"',
  '5 on 5"',
  '5 on 5.5"',
  '6 on 5.5"',
  '8 on 6.5"',
  "8 on 165.1mm",
] as const;

export const TIRE_SIZES = [
  "4.80-8",
  "4.80-12",
  "5.30-12",
  "ST175/80R13",
  "ST185/80R13",
  "ST205/75R14",
  "ST205/75R15",
  "ST215/75R14",
  "ST225/75R15",
  "ST235/80R16",
  "ST235/85R16",
] as const;

export const LOAD_RANGES = ["B", "C", "D", "E"] as const;

export type TrailerStatus = "in_stock" | "reserved" | "sold";
export type TrailerCondition = "new" | "used";

export const STATUS_LABEL: Record<TrailerStatus, string> = {
  in_stock: "On hand",
  reserved: "Reserved",
  sold: "Sold",
};

export type Trailer = {
  id: number;
  vin: string;
  trailerType: string;
  year: number | null;
  make: string;
  model: string;
  sizeLabel: string;
  condition: TrailerCondition;
  status: TrailerStatus;
  costCents: number;
  salePriceCents: number;
  soldPriceCents: number | null;
  notes: string;
  acquiredOn: string | null;
  soldOn: string | null;
};

export type TrailerDraft = {
  vin: string;
  trailerType: string;
  year: number | null;
  make: string;
  model: string;
  sizeLabel: string;
  condition: TrailerCondition;
  status: "in_stock" | "reserved";
  costCents: number;
  salePriceCents: number;
  notes: string;
  acquiredOn: string | null;
};

export type Tire = {
  id: number;
  sizeLabel: string;
  boltPattern: string;
  brand: string;
  loadRange: string;
  quantity: number;
  unitCostCents: number;
  unitSaleCents: number;
  notes: string;
};

export type TireDraft = {
  sizeLabel: string;
  boltPattern: string;
  brand: string;
  loadRange: string;
  quantity: number;
  unitCostCents: number;
  unitSaleCents: number;
  notes: string;
};

export type Sale = {
  id: number;
  kind: "trailer" | "tire";
  label: string;
  detail: string;
  quantity: number;
  unitCostCents: number;
  unitPriceCents: number;
  soldOn: string;
};

export function trailerHeading(t: Pick<Trailer, "year" | "make" | "model" | "trailerType">): string {
  const bits = [t.year ? String(t.year) : "", t.make, t.model].filter(Boolean);
  return bits.join(" ") || t.trailerType;
}

export function units(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? singular : plural}`;
}
