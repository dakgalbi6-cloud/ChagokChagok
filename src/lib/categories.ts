import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import type { TxType } from "../types";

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

// Wrapped in a transaction so concurrent calls (e.g. React StrictMode's double effect invocation) don't both seed.
export async function seedCategoriesIfEmpty() {
  await db.transaction("rw", db.categories, async () => {
    const count = await db.categories.count();
    if (count > 0) return;
    await db.categories.bulkAdd([
      ...DEFAULT_EXPENSE_CATEGORIES.map((name, order) => ({ type: "expense" as TxType, name, order })),
      ...DEFAULT_INCOME_CATEGORIES.map((name, order) => ({ type: "income" as TxType, name, order })),
    ]);
  });
}

export function useCategoryNames(type: TxType): string[] {
  const rows = useLiveQuery(() => db.categories.where("type").equals(type).sortBy("order"), [type]);
  return (rows ?? []).map((r) => r.name);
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
