import { fetchTable, notify, useTable } from "./supabaseTable";
import { supabase } from "./supabaseClient";
import { amountForMonth } from "./budgets";
import { clampDayInMonth } from "./date";
import type { FixedItem } from "../types";

const TABLE = "fixed_items";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromRow(row: any): FixedItem {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    amount: Number(row.amount),
    amountHistory: row.amount_history ?? undefined,
    dayOfMonth: row.day_of_month,
    category: row.category,
    budgetCategories: row.budget_categories ?? undefined,
    initialCarryover: row.initial_carryover != null ? Number(row.initial_carryover) : undefined,
    tag: row.tag,
    startMonth: row.start_month,
    endMonth: row.end_month ?? undefined,
    active: row.active,
    showOnCalendar: row.show_on_calendar ?? undefined,
    fundsNextMonth: row.funds_next_month ?? undefined,
    memo: row.memo ?? undefined,
  };
}

function toRow(item: Partial<FixedItem>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: any = {};
  if ("name" in item) row.name = item.name;
  if ("type" in item) row.type = item.type;
  if ("amount" in item) row.amount = item.amount;
  if ("amountHistory" in item) row.amount_history = item.amountHistory ?? null;
  if ("dayOfMonth" in item) row.day_of_month = item.dayOfMonth;
  if ("category" in item) row.category = item.category;
  if ("budgetCategories" in item) row.budget_categories = item.budgetCategories ?? null;
  if ("initialCarryover" in item) row.initial_carryover = item.initialCarryover ?? null;
  if ("tag" in item) row.tag = item.tag;
  if ("startMonth" in item) row.start_month = item.startMonth;
  if ("endMonth" in item) row.end_month = item.endMonth ?? null;
  if ("active" in item) row.active = item.active;
  if ("showOnCalendar" in item) row.show_on_calendar = item.showOnCalendar ?? null;
  if ("fundsNextMonth" in item) row.funds_next_month = item.fundsNextMonth ?? null;
  if ("memo" in item) row.memo = item.memo ?? null;
  return row;
}

export function useFixedItems(): FixedItem[] | undefined {
  const rows = useTable<object>(TABLE);
  return rows?.map(fromRow);
}

export async function fetchFixedItems(): Promise<FixedItem[]> {
  const rows = await fetchTable<object>(TABLE);
  return rows.map(fromRow);
}

export async function addFixedItem(item: Omit<FixedItem, "id">): Promise<FixedItem> {
  const { data, error } = await supabase.from(TABLE).insert(toRow(item)).select().single();
  if (error) throw error;
  notify(TABLE);
  return fromRow(data);
}

export async function updateFixedItem(id: number, changes: Partial<FixedItem>): Promise<void> {
  const { error } = await supabase.from(TABLE).update(toRow(changes)).eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function deleteFixedItem(id: number): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  notify(TABLE);
  // The DB cascade-deletes this item's auto-generated transactions; tell transaction
  // readers (calendar, dashboard, ...) to refetch so they drop off screen immediately.
  notify("transactions");
}

// A unique index on transactions(fixed_item_id, date) makes this upsert idempotent, so
// concurrent calls (e.g. React StrictMode's double effect invocation) can't generate a
// duplicate row for the same item+month without needing a client transaction.
export async function ensureFixedTransactionsForMonth(monthKeyStr: string) {
  const allItems = await fetchFixedItems();
  const activeItems = allItems.filter((it) => it.active && !(it.budgetCategories && it.budgetCategories.length > 0));

  for (const item of activeItems) {
    if (item.startMonth > monthKeyStr) continue;
    if (item.endMonth && item.endMonth < monthKeyStr) continue;
    if (item.id == null) continue;

    const day = clampDayInMonth(monthKeyStr, item.dayOfMonth);
    const date = `${monthKeyStr}-${String(day).padStart(2, "0")}`;

    const { error } = await supabase.from("transactions").upsert(
      {
        date,
        type: item.type,
        amount: amountForMonth(item, monthKeyStr),
        category: item.category,
        memo: item.memo ?? item.name,
        tag: item.tag,
        is_fixed: true,
        fixed_item_id: item.id,
        created_at: Date.now(),
      },
      { onConflict: "fixed_item_id,date", ignoreDuplicates: true }
    );
    if (error) throw error;
  }
  notify("transactions");
}
