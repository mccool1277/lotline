-- Lot book: trailers (one row per VIN) and tires (stock by size + bolt pattern).
-- Rows are unowned — this shop book has no accounts.

create table if not exists trailers (
  id                serial primary key,
  vin               text not null,
  trailer_type      text not null,
  year              integer,
  make              text not null default '',
  model             text not null default '',
  size_label        text not null default '',
  condition         text not null default 'used',
  status            text not null default 'in_stock',
  cost_cents        integer not null,
  sale_price_cents  integer not null,
  sold_price_cents  integer,
  notes             text not null default '',
  acquired_on       date,
  sold_on           date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint trailers_vin_unique unique (vin),
  constraint trailers_condition_chk check (condition in ('new', 'used')),
  constraint trailers_status_chk check (status in ('in_stock', 'reserved', 'sold')),
  constraint trailers_cost_chk check (cost_cents >= 0),
  constraint trailers_sale_chk check (sale_price_cents >= 0),
  constraint trailers_sold_price_chk check (sold_price_cents is null or sold_price_cents >= 0),
  constraint trailers_year_chk check (year is null or (year >= 1970 and year <= 2100)),
  constraint trailers_sold_chk check (
    (status = 'sold' and sold_price_cents is not null and sold_on is not null)
    or (status <> 'sold' and sold_price_cents is null and sold_on is null)
  )
);

create index if not exists trailers_status_idx on trailers (status);
create index if not exists trailers_type_idx on trailers (trailer_type);

create table if not exists tires (
  id                serial primary key,
  size_label        text not null,
  bolt_pattern      text not null,
  brand             text not null default '',
  load_range        text not null default '',
  quantity          integer not null default 0,
  unit_cost_cents   integer not null,
  unit_sale_cents   integer not null,
  notes             text not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint tires_qty_chk check (quantity >= 0 and quantity <= 9999),
  constraint tires_cost_chk check (unit_cost_cents >= 0),
  constraint tires_sale_chk check (unit_sale_cents >= 0)
);

create index if not exists tires_bolt_idx on tires (bolt_pattern);
create index if not exists tires_size_idx on tires (size_label);

create table if not exists sales (
  id                serial primary key,
  kind              text not null,
  ref_id            integer,
  label             text not null,
  detail            text not null default '',
  quantity          integer not null,
  unit_cost_cents   integer not null,
  unit_price_cents  integer not null,
  sold_on           date not null default current_date,
  constraint sales_kind_chk check (kind in ('trailer', 'tire')),
  constraint sales_qty_chk check (quantity > 0 and quantity <= 9999),
  constraint sales_cost_chk check (unit_cost_cents >= 0),
  constraint sales_price_chk check (unit_price_cents >= 0)
);

create index if not exists sales_sold_on_idx on sales (sold_on desc);

insert into trailers (
  vin, trailer_type, year, make, model, size_label, condition, status,
  cost_cents, sale_price_cents, sold_price_cents, notes, acquired_on, sold_on
) values
  ('1UYVS2538P3912048', 'Utility', 2023, 'Carry-On', '6x12', '6x12 SA', 'used', 'in_stock', 215000, 349500, null, 'Rear ramp. Fresh deck boards.', '2025-11-02', null),
  ('5NHUBL626R7814402', 'Enclosed cargo', 2024, 'Continental Cargo', '7x16 V-nose', '7x16', 'new', 'in_stock', 685000, 949500, null, 'Side door, 24in stone guard.', '2025-12-01', null),
  ('16V1D1425S1102938', 'Dump', 2025, 'Big Tex', '6x10', '6x10', 'new', 'in_stock', 812500, 1149500, null, 'Tandem, combo gate.', '2025-12-14', null),
  ('4P5FB2024R5582106', 'Flatbed', 2024, 'PJ', '102x20', '102x20', 'used', 'in_stock', 975000, 1345000, null, 'Dovetail and ramps. Tires at 70%.', '2025-10-18', null),
  ('5KTBU1623P2291844', 'Car hauler', 2023, 'Kaufman', '18ft', '18 ft', 'used', 'reserved', 560000, 799500, null, 'Hold for a cash buyer. Spare mounted.', '2025-09-30', null),
  ('4ZEBU1822N4401187', 'Equipment', 2022, 'Load Trail', '83x18', '83x18', 'used', 'in_stock', 640000, 875000, null, 'Drive-over fenders. Electric brakes.', '2025-11-21', null),
  ('5CGGS1628M3307721', 'Livestock', 2021, 'CM', '6x16 gooseneck', '6x16 GN', 'used', 'sold', 1180000, 1499500, 1525000, 'Sold with a spare. Center gate.', '2025-08-04', '2025-12-12');

insert into tires (
  size_label, bolt_pattern, brand, load_range, quantity, unit_cost_cents, unit_sale_cents, notes
) values
  ('ST205/75R15', '5 on 4.5"', 'Carlisle', 'C', 18, 6400, 9499, 'Radial. Most utility singles.'),
  ('ST225/75R15', '6 on 5.5"', 'Carlisle', 'D', 10, 8200, 11999, 'Tandem enclosed and car haulers.'),
  ('ST235/80R16', '8 on 6.5"', 'Taskmaster', 'E', 8, 12400, 17499, 'Gooseneck and equipment.'),
  ('ST175/80R13', '5 on 4.5"', 'Kenda', 'C', 4, 4900, 7499, 'Older 13in utility.'),
  ('4.80-12', '4 on 4"', 'Carlisle', '', 14, 3200, 4999, 'Small utility and mower trailers.'),
  ('ST235/85R16', '8 on 6.5"', 'Carlisle', 'E', 2, 13100, 18499, 'Low. Reorder at 4.');

insert into sales (
  kind, ref_id, label, detail, quantity, unit_cost_cents, unit_price_cents, sold_on
)
select 'trailer', id, '2021 CM 6x16 gooseneck', vin, 1, cost_cents, sold_price_cents, sold_on
from trailers
where vin = '5CGGS1628M3307721';

insert into sales (
  kind, ref_id, label, detail, quantity, unit_cost_cents, unit_price_cents, sold_on
)
select 'tire', id, size_label, bolt_pattern || ' · ' || brand, 4, unit_cost_cents, unit_sale_cents, date '2025-12-20'
from tires
where size_label = 'ST205/75R15' and bolt_pattern = '5 on 4.5"'
limit 1;
