import { fetchTable, notify, useTable } from "./supabaseTable";
import { supabase } from "./supabaseClient";
import type { Transaction } from "../types";

const TABLE = "transactions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromRow(row: any): Transaction {
  return {
    id: row.id,
    date: row.date,
    type: row.type,
    amount: Number(row.amount),
    category: row.category,
    memo: row.memo,
    tag: row.tag,
    isFixed: row.is_fixed,
    fixedItemId: row.fixed_item_id ?? undefined,
    budgetItemId: row.budget_item_id != null ? row.budget_item_id : row.budget_opt_out ? null : undefined,
    createdAt: Number(row.created_at),
  };
}

function toRow(tx: Partial<Transaction>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: any = {};
  if ("date" in tx) row.date = tx.date;
  if ("type" in tx) row.type = tx.type;
  if ("amount" in tx) row.amount = tx.amount;
  if ("category" in tx) row.category = tx.category;
  if ("memo" in tx) row.memo = tx.memo;
  if ("tag" in tx) row.tag = tx.tag;
  if ("isFixed" in tx) row.is_fixed = tx.isFixed;
  if ("fixedItemId" in tx) row.fixed_item_id = tx.fixedItemId ?? null;
  if ("budgetItemId" in tx) {
    row.budget_item_id = typeof tx.budgetItemId === "number" ? tx.budgetItemId : null;
    row.budget_opt_out = tx.budgetItemId === null;
  }
  if ("createdAt" in tx) row.created_at = tx.createdAt;
  return row;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Build = (query: any) => any;

export function useTransactions(build?: Build, deps: unknown[] = []): Transaction[] | undefined {
  const rows = useTable<object>(TABLE, build, deps);
  return rows?.map(fromRow);
}

export async function fetchTransactions(build?: Build): Promise<Transaction[]> {
  const rows = await fetchTable<object>(TABLE, build);
  return rows.map(fromRow);
}

export async function addTransaction(tx: Omit<Transaction, "id">): Promise<Transaction> {
  const { data, error } = await supabase.from(TABLE).insert(toRow(tx)).select().single();
  if (error) throw error;
  notify(TABLE);
  return fromRow(data);
}

export async function updateTransaction(id: number, changes: Partial<Transaction>): Promise<void> {
  const { error } = await supabase.from(TABLE).update(toRow(changes)).eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function deleteTransaction(id: number): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function bulkDeleteTransactions(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from(TABLE).delete().in("id", ids);
  if (error) throw error;
  notify(TABLE);
}
