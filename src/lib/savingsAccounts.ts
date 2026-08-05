import { notify, useTable } from "./supabaseTable";
import { supabase } from "./supabaseClient";
import type { SavingsAccount } from "../types";

const TABLE = "savings_accounts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromRow(row: any): SavingsAccount {
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    monthlyAmount: Number(row.monthly_amount),
    startDate: row.start_date,
    maturityDate: row.maturity_date,
    active: row.active,
    memo: row.memo ?? undefined,
  };
}

function toRow(s: Partial<SavingsAccount>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: any = {};
  if ("name" in s) row.name = s.name;
  if ("tag" in s) row.tag = s.tag;
  if ("monthlyAmount" in s) row.monthly_amount = s.monthlyAmount;
  if ("startDate" in s) row.start_date = s.startDate;
  if ("maturityDate" in s) row.maturity_date = s.maturityDate;
  if ("active" in s) row.active = s.active;
  if ("memo" in s) row.memo = s.memo;
  return row;
}

export function useSavingsAccounts(): SavingsAccount[] | undefined {
  const rows = useTable<object>(TABLE);
  return rows?.map(fromRow);
}

export async function addSavingsAccount(account: Omit<SavingsAccount, "id">): Promise<SavingsAccount> {
  const { data, error } = await supabase.from(TABLE).insert(toRow(account)).select().single();
  if (error) throw error;
  notify(TABLE);
  return fromRow(data);
}

export async function updateSavingsAccount(id: number, changes: Partial<SavingsAccount>): Promise<void> {
  const { error } = await supabase.from(TABLE).update(toRow(changes)).eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function deleteSavingsAccount(id: number): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  notify(TABLE);
}
