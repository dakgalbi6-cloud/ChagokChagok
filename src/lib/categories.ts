import { notify, useTable } from "./supabaseTable";
import { supabase } from "./supabaseClient";
import type { TxType } from "../types";

const TABLE = "categories";

export interface CategoryRow {
  id: number;
  type: TxType;
  name: string;
  order: number;
}

// Seed values only — the editable source of truth lives in the `categories` table.
export const DEFAULT_EXPENSE_CATEGORIES = [
  "식비",
  "카페/간식",
  "생활용품",
  "주거/관리비",
  "공과금",
  "통신비",
  "교통/차량",
  "의료/건강",
  "패션/미용",
  "문화/여가",
  "경조사",
  "교육/자기계발",
  "육아",
  "보험",
  "저축/투자",
  "기타",
];

export const DEFAULT_INCOME_CATEGORIES = ["급여", "상여/보너스", "부수입", "용돈", "이자/배당", "환급/캐시백", "기타"];

// unique(type, name) + ignoreDuplicates makes this idempotent under concurrent calls
// (e.g. React StrictMode's double effect invocation) without needing a client transaction.
export async function seedCategoriesIfEmpty() {
  const { count, error: countError } = await supabase.from(TABLE).select("id", { count: "exact", head: true });
  if (countError) throw countError;
  if (count && count > 0) return;
  const { error } = await supabase
    .from(TABLE)
    .upsert(
      [
        ...DEFAULT_EXPENSE_CATEGORIES.map((name, order) => ({ type: "expense" as TxType, name, order })),
        ...DEFAULT_INCOME_CATEGORIES.map((name, order) => ({ type: "income" as TxType, name, order })),
      ],
      { onConflict: "type,name", ignoreDuplicates: true }
    );
  if (error) throw error;
  notify(TABLE);
}

export function useCategories(type: TxType): CategoryRow[] {
  const rows = useTable<CategoryRow>(TABLE, (q) => q.eq("type", type).order("order"), [type]);
  return rows ?? [];
}

export function useCategoryNames(type: TxType): string[] {
  return useCategories(type).map((r) => r.name);
}

export async function addCategory(type: TxType, name: string, order: number): Promise<void> {
  const { error } = await supabase.from(TABLE).insert({ type, name, order });
  if (error) throw error;
  notify(TABLE);
}

export async function deleteCategory(id: number): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  notify(TABLE);
}

export async function swapCategoryOrder(a: { id: number; order: number }, b: { id: number; order: number }): Promise<void> {
  const { error: e1 } = await supabase.from(TABLE).update({ order: b.order }).eq("id", a.id);
  if (e1) throw e1;
  const { error: e2 } = await supabase.from(TABLE).update({ order: a.order }).eq("id", b.id);
  if (e2) throw e2;
  notify(TABLE);
}

export const TAG_LABEL: Record<string, string> = {
  husband: "남편통장",
  wife: "아내통장",
  joint: "공동통장",
};

export const ACCOUNT_CATEGORIES = {
  asset: ["현금", "예금", "적금", "투자/주식", "연금", "부동산", "기타 자산"],
  liability: ["전세자금대출", "주택담보대출", "신용대출", "카드빚", "기타 부채"],
};
