import { notify, useTable } from "./supabaseTable";
import { supabase } from "./supabaseClient";
import type { Account } from "../types";

const TABLE = "accounts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromRow(row: any): Account {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    category: row.category,
    balance: Number(row.balance),
    memo: row.memo ?? undefined,
    updatedAt: Number(row.updated_at),
  };
}

function toRow(a: Partial<Account>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: any = {};
  if ("name" in a) row.name = a.name;
  if ("kind" in a) row.kind = a.kind;
  if ("category" in a) row.category = a.category;
  if ("balance" in a) row.balance = a.balance;
  if ("memo" in a) row.memo = a.memo;
  if ("updatedAt" in a) row.updated_at = a.updatedAt;
  return row;
}

export function useAccounts(): Account[] | undefined {
  const rows = useTable<object>(TABLE);
  return rows?.map(fromRow);
}

export async function addAccount(account: Omit<Account, "id">): Promise<Account> {
  const { data, error } = await supabase.from(TABLE).insert(toRow(account)).select().single();
  if (error) throw error;
  notify(TABLE);
  return fromRow(data);
}

export async function updateAccount(id: number, changes: Partial<Account>): Promise<void> {
  const { error } = await supabase.from(TABLE).update(toRow(changes)).eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function deleteAccount(id: number): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  notify(TABLE);
}
