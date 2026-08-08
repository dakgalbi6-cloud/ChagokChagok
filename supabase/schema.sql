-- ChagokChagok (arin) schema for Supabase/Postgres.
-- Run this once in the Supabase SQL editor for a fresh project.
--
-- SECURITY NOTE: this app has no user auth. The policies below grant the
-- `anon` role full read/write access to every table, guarded only by the
-- Supabase anon key. Once this app is deployed, anyone who extracts that key
-- from the deployed JS bundle can read and modify all data. That's an
-- accepted tradeoff for this single-workspace personal app; add real auth
-- (Supabase Auth + per-row `user_id` policies) before this holds anything
-- you wouldn't want a stranger to see or edit.

create table if not exists fixed_items (
  id integer generated always as identity primary key,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  amount numeric not null,
  amount_history jsonb,
  day_of_month integer not null,
  category text not null,
  budget_categories text[],
  initial_carryover numeric,
  tag text not null check (tag in ('husband', 'wife', 'joint')),
  start_month text not null,
  end_month text,
  active boolean not null default true,
  show_on_calendar boolean,
  funds_next_month boolean,
  memo text
);

create index if not exists fixed_items_type_idx on fixed_items (type);
create index if not exists fixed_items_active_idx on fixed_items (active);
create index if not exists fixed_items_day_of_month_idx on fixed_items (day_of_month);

create table if not exists transactions (
  id integer generated always as identity primary key,
  date date not null,
  type text not null check (type in ('expense', 'income')),
  amount numeric not null,
  category text not null,
  memo text not null default '',
  tag text not null check (tag in ('husband', 'wife', 'joint')),
  is_fixed boolean not null default false,
  -- cascade: a fixed item's auto-generated transactions are its calendar footprint, not
  -- independent records — deleting the fixed item should make them disappear, not orphan them.
  fixed_item_id integer references fixed_items (id) on delete cascade,
  -- budget_item_id set -> explicit budget link; budget_item_id null + budget_opt_out true ->
  -- explicitly excluded from budget matching; both null/false -> auto category match.
  -- (Dexie modeled this as number | null | undefined on one field; Postgres needs the two
  -- null-ish states split into separate columns to stay distinguishable.)
  budget_item_id integer,
  budget_opt_out boolean not null default false,
  created_at bigint not null
);

create index if not exists transactions_date_idx on transactions (date);
create index if not exists transactions_type_idx on transactions (type);
create index if not exists transactions_category_idx on transactions (category);
create index if not exists transactions_tag_idx on transactions (tag);
create index if not exists transactions_fixed_item_id_idx on transactions (fixed_item_id);
create index if not exists transactions_date_type_idx on transactions (date, type);

-- Guards ensureFixedTransactionsForMonth() against generating a duplicate
-- auto-transaction for the same fixed item in the same month if it's ever
-- invoked twice concurrently (e.g. React StrictMode's double effect).
-- No WHERE predicate: Postgres treats every NULL fixed_item_id as distinct, so manual
-- transactions (fixed_item_id null) never collide with each other here for free — and a
-- *partial* unique index isn't usable as an ON CONFLICT arbiter via PostgREST's upsert,
-- which can only target a plain column-list constraint.
create unique index if not exists transactions_fixed_item_date_unique
  on transactions (fixed_item_id, date);

create table if not exists categories (
  id integer generated always as identity primary key,
  type text not null check (type in ('expense', 'income')),
  name text not null,
  "order" integer not null,
  unique (type, name)
);

create index if not exists categories_type_order_idx on categories (type, "order");

create table if not exists savings_accounts (
  id integer generated always as identity primary key,
  name text not null,
  tag text not null check (tag in ('husband', 'wife', 'joint')),
  monthly_amount numeric not null,
  start_date date not null,
  maturity_date date not null,
  active boolean not null default true,
  memo text
);

create index if not exists savings_accounts_tag_idx on savings_accounts (tag);
create index if not exists savings_accounts_active_idx on savings_accounts (active);

create table if not exists accounts (
  id integer generated always as identity primary key,
  name text not null,
  kind text not null check (kind in ('asset', 'liability')),
  category text not null,
  balance numeric not null,
  memo text,
  updated_at bigint not null
);

create index if not exists accounts_kind_idx on accounts (kind);

-- Row Level Security: enabled but wide open to `anon` (see security note above).
alter table transactions enable row level security;
alter table fixed_items enable row level security;
alter table categories enable row level security;
alter table savings_accounts enable row level security;
alter table accounts enable row level security;

create policy "anon full access" on transactions for all to anon using (true) with check (true);
create policy "anon full access" on fixed_items for all to anon using (true) with check (true);
create policy "anon full access" on categories for all to anon using (true) with check (true);
create policy "anon full access" on savings_accounts for all to anon using (true) with check (true);
create policy "anon full access" on accounts for all to anon using (true) with check (true);
