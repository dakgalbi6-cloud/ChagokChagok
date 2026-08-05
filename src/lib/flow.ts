import type { FixedItem, Tag, Transaction } from "../types";
import { effectiveTagFor, isCommittedTransaction } from "./budgets";

export interface PersonFlow {
  income: number;
  flatFixedExpense: number; // 고정지출 (정액) — auto-generated flat bills
  budgetFixedExpense: number; // 예산형 고정지출 — actual spend matched into a budget cap
  fixedExpense: number; // flatFixedExpense + budgetFixedExpense
  savings: number; // 저축/투자 category portion of fixedExpense
  variableExpense: number;
  net: number;
}

export function computeFlowForTag(tag: Tag, tx: Transaction[], fixedItems: FixedItem[]): PersonFlow {
  let income = 0;
  let flatFixedExpense = 0;
  let budgetFixedExpense = 0;
  let savings = 0;
  let variableExpense = 0;
  for (const t of tx) {
    if (effectiveTagFor(t, fixedItems) !== tag) continue;
    if (t.type === "income") {
      income += t.amount;
      continue;
    }
    if (t.isFixed) {
      flatFixedExpense += t.amount;
      if (t.category === "저축/투자") savings += t.amount;
    } else if (isCommittedTransaction(t, fixedItems)) {
      budgetFixedExpense += t.amount;
      if (t.category === "저축/투자") savings += t.amount;
    } else {
      variableExpense += t.amount;
    }
  }
  const fixedExpense = flatFixedExpense + budgetFixedExpense;
  return {
    income,
    flatFixedExpense,
    budgetFixedExpense,
    fixedExpense,
    savings,
    variableExpense,
    net: income - fixedExpense - variableExpense,
  };
}
