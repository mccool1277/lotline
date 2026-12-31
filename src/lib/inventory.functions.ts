import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";
import type { Sale, Tire, Trailer, TrailerCondition, TrailerStatus } from "@/lib/catalog";
import { isRealDate } from "@/lib/money";

const TRAILER_COLS = `
  id, vin, trailer_type, year, make, model, size_label, condition, status,
  cost_cents, sale_price_cents, sold_price_cents, notes,
  acquired_on::text as acquired_on, sold_on::text as sold_on
`;

type TrailerRow = {
  id: number;
  vin: string;
  trailer_type: string;
  year: number | null;
  make: string;
  model: string;
  size_label: string;
  condition: TrailerCondition;
  status: TrailerStatus;
  cost_cents: number;
  sale_price_cents: number;
  sold_price_cents: number | null;
  notes: string;
  acquired_on: string | null;
  sold_on: string | null;
};

type TireRow = {
  id: number;
  size_label: string;
  bolt_pattern: string;
  brand: string;
  load_range: string;
  quantity: number;
  unit_cost_cents: number;
  unit_sale_cents: number;
  notes: string;
};

type SaleRow = {
  id: number;
  kind: "trailer" | "tire";
  label: string;
  detail: string;
  quantity: number;
  unit_cost_cents: number;
  unit_price_cents: number;
  sold_on: string;
};

function mapTrailer(row: TrailerRow): Trailer {
  return {
    id: row.id,
    vin: row.vin,
    trailerType: row.trailer_type,
    year: row.year,
    make: row.make,
    model: row.model,
    sizeLabel: row.size_label,
    condition: row.condition,
    status: row.status,
    costCents: row.cost_cents,
    salePriceCents: row.sale_price_cents,
    soldPriceCents: row.sold_price_cents,
    notes: row.notes,
    acquiredOn: row.acquired_on,
    soldOn: row.sold_on,
  };
}

function mapTire(row: TireRow): Tire {
  return {
    id: row.id,
    sizeLabel: row.size_label,
    boltPattern: row.bolt_pattern,
    brand: row.brand,
    loadRange: row.load_range,
    quantity: row.quantity,
    unitCostCents: row.unit_cost_cents,
    unitSaleCents: row.unit_sale_cents,
    notes: row.notes,
  };
}

function mapSale(row: SaleRow): Sale {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    detail: row.detail,
    quantity: row.quantity,
    unitCostCents: row.unit_cost_cents,
    unitPriceCents: row.unit_price_cents,
    soldOn: row.sold_on,
  };
}

function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

function normalizeVin(vin: string): string {
  return vin.replace(/[\s-]/g, "").toUpperCase();
}

function fail(message: string): never {
  throw new Error(message);
}

function rethrowVin(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  if (/unique|duplicate key/i.test(message)) {
    fail("That VIN is already in the book.");
  }
  throw err instanceof Error ? err : new Error(message);
}

const moneyField = z.number().int().min(0).max(50_000_000);

const trailerDraftSchema = z.object({
  vin: z.string(),
  trailerType: z.string(),
  year: z.number().int().nullable(),
  make: z.string(),
  model: z.string(),
  sizeLabel: z.string(),
  condition: z.enum(["new", "used"]),
  status: z.enum(["in_stock", "reserved"]),
  costCents: moneyField,
  salePriceCents: moneyField,
  notes: z.string(),
  acquiredOn: z.string().nullable(),
});

const tireDraftSchema = z.object({
  sizeLabel: z.string(),
  boltPattern: z.string(),
  brand: z.string(),
  loadRange: z.string(),
  quantity: z.number().int(),
  unitCostCents: moneyField,
  unitSaleCents: moneyField,
  notes: z.string(),
});

function cleanText(value: string, max: number, label: string, required = false): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (required && !text) fail(`${label} is required.`);
  if (text.length > max) fail(`${label} is too long.`);
  return text;
}

function cleanDate(value: string | null, label: string): string | null {
  if (!value) return null;
  if (!isRealDate(value)) fail(`${label} is not a real date.`);
  return value;
}

function parseTrailerDraft(input: unknown) {
  const parsed = trailerDraftSchema.safeParse(input);
  if (!parsed.success) fail("Check the trailer fields and try again.");
  const data = parsed.data;
  const vin = normalizeVin(data.vin);
  if (!/^[A-Z0-9]{5,17}$/.test(vin)) {
    fail("VIN or serial should be 5–17 letters and numbers, no spaces.");
  }
  const year = data.year;
  if (year !== null && (year < 1970 || year > 2100)) fail("Year looks off.");
  return {
    vin,
    trailerType: cleanText(data.trailerType, 40, "Type", true),
    year,
    make: cleanText(data.make, 40, "Make"),
    model: cleanText(data.model, 40, "Model"),
    sizeLabel: cleanText(data.sizeLabel, 40, "Size"),
    condition: data.condition,
    status: data.status,
    costCents: data.costCents,
    salePriceCents: data.salePriceCents,
    notes: data.notes.trim().slice(0, 400),
    acquiredOn: cleanDate(data.acquiredOn, "Acquired date"),
  };
}

function parseTireDraft(input: unknown) {
  const parsed = tireDraftSchema.safeParse(input);
  if (!parsed.success) fail("Check the tire fields and try again.");
  const data = parsed.data;
  if (data.quantity < 0 || data.quantity > 9999) fail("Quantity must be between 0 and 9999.");
  return {
    sizeLabel: cleanText(data.sizeLabel, 40, "Size", true),
    boltPattern: cleanText(data.boltPattern, 40, "Bolt pattern", true),
    brand: cleanText(data.brand, 40, "Brand"),
    loadRange: cleanText(data.loadRange, 8, "Load range"),
    quantity: data.quantity,
    unitCostCents: data.unitCostCents,
    unitSaleCents: data.unitSaleCents,
    notes: data.notes.trim().slice(0, 400),
  };
}

const idSchema = z.object({ id: z.number().int().positive() });

export const getOverview = createServerFn({ method: "GET" }).handler(async () => {
  const sql = await getSql();
  const [trailerSums, tireSums, saleSums, types, bolts, yardRows, recent] = await Promise.all([
    sql<{ cost: number; ask: number; units: number }>`
      select
        coalesce(sum(cost_cents) filter (where status <> 'sold'), 0) as cost,
        coalesce(sum(sale_price_cents) filter (where status <> 'sold'), 0) as ask,
        count(*) filter (where status <> 'sold') as units
      from trailers
    `,
    sql<{ cost: number; ask: number; units: number; skus: number }>`
      select
        coalesce(sum(quantity::bigint * unit_cost_cents::bigint), 0) as cost,
        coalesce(sum(quantity::bigint * unit_sale_cents::bigint), 0) as ask,
        coalesce(sum(quantity), 0) as units,
        count(*) filter (where quantity > 0) as skus
      from tires
    `,
    sql<{ margin: number; revenue: number }>`
      select
        coalesce(sum(quantity::bigint * (unit_price_cents - unit_cost_cents)::bigint), 0) as margin,
        coalesce(sum(quantity::bigint * unit_price_cents::bigint), 0) as revenue
      from sales
    `,
    sql<{ trailer_type: string; units: number; cost: number }>`
      select trailer_type, count(*) as units, coalesce(sum(cost_cents), 0) as cost
      from trailers
      where status <> 'sold'
      group by trailer_type
      order by cost desc, trailer_type
    `,
    sql<{ bolt_pattern: string; quantity: number; cost: number; ask: number }>`
      select
        bolt_pattern,
        coalesce(sum(quantity::bigint), 0) as quantity,
        coalesce(sum(quantity::bigint * unit_cost_cents::bigint), 0) as cost,
        coalesce(sum(quantity::bigint * unit_sale_cents::bigint), 0) as ask
      from tires
      group by bolt_pattern
      order by bolt_pattern
    `,
    sql<TrailerRow>`
      select
        id, vin, trailer_type, year, make, model, size_label, condition, status,
        cost_cents, sale_price_cents, sold_price_cents, notes,
        acquired_on::text as acquired_on, sold_on::text as sold_on
      from trailers
      where status <> 'sold'
      order by cost_cents desc, id desc
      limit 5
    `,
    sql<SaleRow>`
      select id, kind, label, detail, quantity, unit_cost_cents, unit_price_cents,
             sold_on::text as sold_on
      from sales
      order by sold_on desc, id desc
      limit 6
    `,
  ]);

  const trailer = trailerSums[0] ?? { cost: 0, ask: 0, units: 0 };
  const tire = tireSums[0] ?? { cost: 0, ask: 0, units: 0, skus: 0 };
  const sale = saleSums[0] ?? { margin: 0, revenue: 0 };
  const costCents = Number(trailer.cost) + Number(tire.cost);
  const askCents = Number(trailer.ask) + Number(tire.ask);

  return {
    costCents,
    askCents,
    openMarginCents: askCents - costCents,
    realizedMarginCents: Number(sale.margin),
    realizedRevenueCents: Number(sale.revenue),
    trailerUnits: Number(trailer.units),
    trailerCostCents: Number(trailer.cost),
    tireUnits: Number(tire.units),
    tireCostCents: Number(tire.cost),
    tireSkus: Number(tire.skus),
    types: types.map((row) => ({
      type: row.trailer_type,
      units: Number(row.units),
      costCents: Number(row.cost),
    })),
    bolts: bolts.map((row) => ({
      boltPattern: row.bolt_pattern,
      quantity: Number(row.quantity),
      costCents: Number(row.cost),
      askCents: Number(row.ask),
    })),
    yard: yardRows.map(mapTrailer),
    recentSales: recent.map(mapSale),
  };
});

const listTrailerSearch = z.object({
  q: z.string().default(""),
  status: z.enum(["all", "in_stock", "reserved", "sold"]).default("in_stock"),
  type: z.string().default("all"),
});

export const listTrailers = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const parsed = listTrailerSearch.safeParse(input ?? {});
    if (!parsed.success) fail("Could not read that filter.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const q = data.q.trim();
    const pattern = q ? likePattern(q) : "";
    const type = data.type.trim() || "all";
    const rows = await sql.query<TrailerRow>(
      `select ${TRAILER_COLS}
       from trailers
       where ($1 = '' or vin ilike $1 escape '\\' or make ilike $1 escape '\\'
              or model ilike $1 escape '\\' or size_label ilike $1 escape '\\'
              or trailer_type ilike $1 escape '\\')
         and ($2 = 'all' or status = $2)
         and ($3 = 'all' or trailer_type = $3)
       order by case status when 'in_stock' then 0 when 'reserved' then 1 else 2 end,
                acquired_on desc nulls last, id desc`,
      [pattern, data.status, type],
    );
    const counts = await sql.query<{ status: TrailerStatus; n: number }>(
      `select status, count(*) as n
       from trailers
       where ($1 = '' or vin ilike $1 escape '\\' or make ilike $1 escape '\\'
              or model ilike $1 escape '\\' or size_label ilike $1 escape '\\'
              or trailer_type ilike $1 escape '\\')
         and ($2 = 'all' or trailer_type = $2)
       group by status`,
      [pattern, type],
    );
    const types = await sql<{ trailer_type: string }>`
      select distinct trailer_type from trailers order by trailer_type
    `;
    const tally: Record<TrailerStatus | "all", number> = {
      all: 0,
      in_stock: 0,
      reserved: 0,
      sold: 0,
    };
    for (const row of counts) {
      const n = Number(row.n);
      tally[row.status] = n;
      tally.all += n;
    }
    return {
      rows: rows.map(mapTrailer),
      counts: tally,
      types: types.map((row) => row.trailer_type),
    };
  });

export const createTrailer = createServerFn({ method: "POST" })
  .validator(parseTrailerDraft)
  .handler(async ({ data }) => {
    const sql = await getSql();
    try {
      const rows = await sql.query<TrailerRow>(
        `insert into trailers (
           vin, trailer_type, year, make, model, size_label, condition, status,
           cost_cents, sale_price_cents, notes, acquired_on
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         returning ${TRAILER_COLS}`,
        [
          data.vin,
          data.trailerType,
          data.year,
          data.make,
          data.model,
          data.sizeLabel,
          data.condition,
          data.status,
          data.costCents,
          data.salePriceCents,
          data.notes,
          data.acquiredOn,
        ],
      );
      return mapTrailer(rows[0]);
    } catch (err) {
      rethrowVin(err);
    }
  });

export const updateTrailer = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const obj = z.object({ id: z.number().int().positive(), draft: trailerDraftSchema }).safeParse(input);
    if (!obj.success) fail("Check the trailer fields and try again.");
    return { id: obj.data.id, draft: parseTrailerDraft(obj.data.draft) };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const existing = await sql.query<TrailerRow>(
      `select ${TRAILER_COLS} from trailers where id = $1`,
      [data.id],
    );
    const current = existing[0];
    if (!current) fail("That trailer is no longer in the book.");
    const status: TrailerStatus = current.status === "sold" ? "sold" : data.draft.status;
    try {
      const rows = await sql.query<TrailerRow>(
        `update trailers set
           vin = $2,
           trailer_type = $3,
           year = $4,
           make = $5,
           model = $6,
           size_label = $7,
           condition = $8,
           status = $9,
           cost_cents = $10,
           sale_price_cents = $11,
           notes = $12,
           acquired_on = $13,
           updated_at = now()
         where id = $1
         returning ${TRAILER_COLS}`,
        [
          data.id,
          data.draft.vin,
          data.draft.trailerType,
          data.draft.year,
          data.draft.make,
          data.draft.model,
          data.draft.sizeLabel,
          data.draft.condition,
          status,
          data.draft.costCents,
          data.draft.salePriceCents,
          data.draft.notes,
          data.draft.acquiredOn,
        ],
      );
      if (current.status === "sold") {
        const heading = [data.draft.year, data.draft.make, data.draft.model].filter(Boolean).join(" ");
        await sql.query(
          `update sales
             set label = $2, detail = $3, unit_cost_cents = $4
           where kind = 'trailer' and ref_id = $1`,
          [data.id, heading || data.draft.trailerType, data.draft.vin, data.draft.costCents],
        );
      }
      return mapTrailer(rows[0]);
    } catch (err) {
      rethrowVin(err);
    }
  });

const sellTrailerSchema = z.object({
  id: z.number().int().positive(),
  soldPriceCents: moneyField,
  soldOn: z.string(),
});

export const sellTrailer = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = sellTrailerSchema.safeParse(input);
    if (!parsed.success) fail("Enter the price it sold for.");
    if (!isRealDate(parsed.data.soldOn)) fail("Sold date is not a real date.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TrailerRow>(
      `update trailers set
         status = 'sold',
         sold_price_cents = $2,
         sold_on = $3,
         updated_at = now()
       where id = $1 and status <> 'sold'
       returning ${TRAILER_COLS}`,
      [data.id, data.soldPriceCents, data.soldOn],
    );
    const row = rows[0];
    if (!row) fail("That trailer is already sold or no longer in the book.");
    const label = [row.year, row.make, row.model].filter(Boolean).join(" ") || row.trailer_type;
    await sql.query(
      `insert into sales (kind, ref_id, label, detail, quantity, unit_cost_cents, unit_price_cents, sold_on)
       values ('trailer', $1, $2, $3, 1, $4, $5, $6)`,
      [row.id, label, row.vin, row.cost_cents, data.soldPriceCents, data.soldOn],
    );
    return mapTrailer(row);
  });

export const returnTrailer = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) fail("Could not find that trailer.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TrailerRow>(
      `update trailers set
         status = 'in_stock',
         sold_price_cents = null,
         sold_on = null,
         updated_at = now()
       where id = $1 and status = 'sold'
       returning ${TRAILER_COLS}`,
      [data.id],
    );
    if (!rows[0]) fail("That trailer is not marked sold.");
    await sql.query(`delete from sales where kind = 'trailer' and ref_id = $1`, [data.id]);
    return mapTrailer(rows[0]);
  });

export const deleteTrailer = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) fail("Could not find that trailer.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<{ id: number }>(`delete from trailers where id = $1 returning id`, [
      data.id,
    ]);
    if (!rows[0]) fail("That trailer is no longer in the book.");
    await sql.query(`delete from sales where kind = 'trailer' and ref_id = $1`, [data.id]);
    return { id: data.id };
  });

const listTireSearch = z.object({
  q: z.string().default(""),
  bolt: z.string().default("all"),
});

export const listTires = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const parsed = listTireSearch.safeParse(input ?? {});
    if (!parsed.success) fail("Could not read that filter.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const q = data.q.trim();
    const pattern = q ? likePattern(q) : "";
    const bolt = data.bolt.trim() || "all";
    const rows = await sql.query<TireRow>(
      `select id, size_label, bolt_pattern, brand, load_range, quantity,
              unit_cost_cents, unit_sale_cents, notes
       from tires
       where ($1 = '' or size_label ilike $1 escape '\\' or bolt_pattern ilike $1 escape '\\'
              or brand ilike $1 escape '\\' or load_range ilike $1 escape '\\')
         and ($2 = 'all' or bolt_pattern = $2)
       order by bolt_pattern, size_label, brand, id`,
      [pattern, bolt],
    );
    const bolts = await sql<{ bolt_pattern: string }>`
      select distinct bolt_pattern from tires order by bolt_pattern
    `;
    const stock = rows.reduce(
      (sum, row) => {
        sum.quantity += Number(row.quantity);
        sum.costCents += Number(row.quantity) * Number(row.unit_cost_cents);
        sum.askCents += Number(row.quantity) * Number(row.unit_sale_cents);
        return sum;
      },
      { quantity: 0, costCents: 0, askCents: 0 },
    );
    return {
      rows: rows.map(mapTire),
      bolts: bolts.map((row) => row.bolt_pattern),
      stock,
    };
  });

export const createTire = createServerFn({ method: "POST" })
  .validator(parseTireDraft)
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TireRow>(
      `insert into tires (
         size_label, bolt_pattern, brand, load_range, quantity, unit_cost_cents, unit_sale_cents, notes
       ) values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning id, size_label, bolt_pattern, brand, load_range, quantity,
                 unit_cost_cents, unit_sale_cents, notes`,
      [
        data.sizeLabel,
        data.boltPattern,
        data.brand,
        data.loadRange,
        data.quantity,
        data.unitCostCents,
        data.unitSaleCents,
        data.notes,
      ],
    );
    return mapTire(rows[0]);
  });

export const updateTire = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const obj = z.object({ id: z.number().int().positive(), draft: tireDraftSchema }).safeParse(input);
    if (!obj.success) fail("Check the tire fields and try again.");
    return { id: obj.data.id, draft: parseTireDraft(obj.data.draft) };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TireRow>(
      `update tires set
         size_label = $2,
         bolt_pattern = $3,
         brand = $4,
         load_range = $5,
         quantity = $6,
         unit_cost_cents = $7,
         unit_sale_cents = $8,
         notes = $9,
         updated_at = now()
       where id = $1
       returning id, size_label, bolt_pattern, brand, load_range, quantity,
                 unit_cost_cents, unit_sale_cents, notes`,
      [
        data.id,
        data.draft.sizeLabel,
        data.draft.boltPattern,
        data.draft.brand,
        data.draft.loadRange,
        data.draft.quantity,
        data.draft.unitCostCents,
        data.draft.unitSaleCents,
        data.draft.notes,
      ],
    );
    if (!rows[0]) fail("That tire stock is no longer in the book.");
    return mapTire(rows[0]);
  });

const receiveSchema = z.object({
  id: z.number().int().positive(),
  quantity: z.number().int().min(1).max(9999),
  unitCostCents: z.number().int().min(0).max(50_000_000).nullable(),
});

export const receiveTires = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = receiveSchema.safeParse(input);
    if (!parsed.success) fail("Enter how many tires came in.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TireRow>(
      `update tires set
         quantity = quantity + $2,
         unit_cost_cents = coalesce($3, unit_cost_cents),
         updated_at = now()
       where id = $1 and quantity + $2 <= 9999
       returning id, size_label, bolt_pattern, brand, load_range, quantity,
                 unit_cost_cents, unit_sale_cents, notes`,
      [data.id, data.quantity, data.unitCostCents],
    );
    if (!rows[0]) fail("Could not add that many. Stock stays under 9,999.");
    return mapTire(rows[0]);
  });

const sellTireSchema = z.object({
  id: z.number().int().positive(),
  quantity: z.number().int().min(1).max(9999),
  unitPriceCents: moneyField,
  soldOn: z.string(),
});

export const sellTires = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = sellTireSchema.safeParse(input);
    if (!parsed.success) fail("Enter a quantity and sale price.");
    if (!isRealDate(parsed.data.soldOn)) fail("Sold date is not a real date.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<TireRow>(
      `update tires set
         quantity = quantity - $2,
         updated_at = now()
       where id = $1 and quantity >= $2
       returning id, size_label, bolt_pattern, brand, load_range, quantity,
                 unit_cost_cents, unit_sale_cents, notes`,
      [data.id, data.quantity],
    );
    const row = rows[0];
    if (!row) fail("Not enough of that tire on hand.");
    const detail = [row.bolt_pattern, row.brand].filter(Boolean).join(" · ");
    await sql.query(
      `insert into sales (kind, ref_id, label, detail, quantity, unit_cost_cents, unit_price_cents, sold_on)
       values ('tire', $1, $2, $3, $4, $5, $6, $7)`,
      [row.id, row.size_label, detail, data.quantity, row.unit_cost_cents, data.unitPriceCents, data.soldOn],
    );
    return mapTire(row);
  });

export const deleteTire = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) fail("Could not find that tire stock.");
    return parsed.data;
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql.query<{ id: number }>(`delete from tires where id = $1 returning id`, [data.id]);
    if (!rows[0]) fail("That tire stock is no longer in the book.");
    return { id: data.id };
  });
