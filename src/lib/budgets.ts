import type { FixedItem, Tag, Transaction } from "../types";
import { clampDayInMonth, dayjs, monthKey } from "./date";

export function isBudgetItem(item: FixedItem): boolean {
  return !!item.budgetCategories && item.budgetCategories.length > 0;
}

// The amount effective for a given month — the latest history entry at or before that month,
// so editing the current amount never rewrites what earlier months already computed with.
export function amountForMonth(item: FixedItem, monthKeyStr: string): number {
  const history = item.amountHistory;
  if (!history || history.length === 0) return item.amount;
  let result = history[0].amount;
  for (const h of history) {
    if (h.month <= monthKeyStr) result = h.amount;
    else break;
  }
  return result;
}

// The date this transaction counts toward for monthly budgeting — normally its real date, except
// income from a FixedItem marked "다음 달 생활비 기준" shifts one month forward: the salary that
// lands in July funds August's spending, so it should count as August's income, not July's.
export function budgetDateFor(t: Transaction, fixedItems: FixedItem[]): string {
  if (t.type !== "income" || !t.isFixed || t.fixedItemId == null) return t.date;
  const item = fixedItems.find((f) => f.id === t.fixedItemId);
  if (!item?.fundsNextMonth) return t.date;
  return dayjs(t.date).add(1, "month").format("YYYY-MM-DD");
}

// Keeps a transaction only if its budgeting date (see budgetDateFor) falls in [start, end]. Pair
// with a query widened by ~1 month at the start so shifted income from the prior period is caught;
// non-lagged transactions filter identically to a plain real-date range check.
export function filterTxForBudgetRange(tx: Transaction[], fixedItems: FixedItem[], start: string, end: string): Transaction[] {
  return tx.filter((t) => {
    const d = budgetDateFor(t, fixedItems);
    return d >= start && d <= end;
  });
}

function isActiveBudgetFor(f: FixedItem, txMonth: string): boolean {
  return f.active && isBudgetItem(f) && f.startMonth <= txMonth && (!f.endMonth || f.endMonth >= txMonth);
}

// Explicit link to this item always counts; linked elsewhere (or opted out) never does; otherwise
// falls back to category match on real variable spending only — a flat bill never double-counts here.
function matchesBudget(t: Transaction, item: FixedItem): boolean {
  if (t.type !== "expense") return false;
  if (t.budgetItemId === item.id) return true;
  if (t.budgetItemId != null) return false;
  if (t.isFixed) return false;
  return (item.budgetCategories ?? []).includes(t.category);
}

export interface BudgetStatus {
  item: FixedItem;
  spent: number;
  remaining: number;
  pct: number;
}

export function computeBudgetStatus(item: FixedItem, monthTx: Transaction[], monthKeyStr: string): BudgetStatus {
  const cap = amountForMonth(item, monthKeyStr);
  const spent = monthTx.filter((t) => matchesBudget(t, item)).reduce((s, t) => s + t.amount, 0);
  return {
    item,
    spent,
    remaining: cap - spent,
    pct: cap > 0 ? Math.min(100, (spent / cap) * 100) : 0,
  };
}

// True for a fixed bill row, an expense explicitly linked to a budget, or one whose category
// falls under an active budget envelope that month (when it hasn't been explicitly linked/opted out).
export function isCommittedTransaction(t: Transaction, fixedItems: FixedItem[]): boolean {
  if (t.isFixed) return true;
  if (t.type !== "expense") return false;
  if (t.budgetItemId === null) return false;
  const txMonth = t.date.slice(0, 7);
  if (typeof t.budgetItemId === "number") {
    const item = fixedItems.find((f) => f.id === t.budgetItemId);
    return !!item && isActiveBudgetFor(item, txMonth);
  }
  return fixedItems.some((f) => isActiveBudgetFor(f, txMonth) && f.budgetCategories!.includes(t.category));
}

// Active budget-type expense items available to link a transaction to for the given month.
export function activeBudgetItemsFor(fixedItems: FixedItem[], monthKeyStr: string): FixedItem[] {
  return fixedItems.filter((f) => f.type === "expense" && isActiveBudgetFor(f, monthKeyStr));
}

function isActiveExpenseItemFor(f: FixedItem, monthKeyStr: string): boolean {
  return f.type === "expense" && f.active && f.startMonth <= monthKeyStr && (!f.endMonth || f.endMonth >= monthKeyStr);
}

// The committed total for a month — flat bills at their fixed amount plus every active budget's
// cap, regardless of how much of each budget has actually been spent yet. Stays constant across
// the month so it doesn't fluctuate as real transactions come in.
export function totalFixedExpenseFor(fixedItems: FixedItem[], monthKeyStr: string): number {
  return fixedItems
    .filter((f) => isActiveExpenseItemFor(f, monthKeyStr))
    .reduce((s, f) => s + amountForMonth(f, monthKeyStr), 0);
}

// The account a transaction is actually attributed to: a flat bill's tag was already copied onto
// its row at creation; anything counted toward a budget (explicit link or category match) is
// attributed to "joint" — the budget's cap leaves its funding tag's account as a lump transfer,
// and every real purchase against it is paid out of the shared pot, regardless of who logged it
// or which tag funds that budget; anything else (pure variable spending, income) keeps its own tag.
export function effectiveTagFor(t: Transaction, fixedItems: FixedItem[]): Tag {
  if (t.isFixed || t.type !== "expense") return t.tag;
  if (t.budgetItemId === null) return t.tag;
  const txMonth = t.date.slice(0, 7);
  if (typeof t.budgetItemId === "number") {
    const item = fixedItems.find((f) => f.id === t.budgetItemId);
    return item && isActiveBudgetFor(item, txMonth) ? "joint" : t.tag;
  }
  const matched = fixedItems.find((f) => isActiveBudgetFor(f, txMonth) && f.budgetCategories!.includes(t.category));
  return matched ? "joint" : t.tag;
}

export interface BudgetCapSummary {
  cap: number; // total committed budget cap for this tag's own budgets this month, regardless of actual spend
  remaining: number; // this month's leftover + carryover, summed — the money that rolls forward
  actualSpent: number; // actual spend so far against this tag's own budgets (a subset of cap)
}

// Committed-cap view of a tag's OWN budgets for one month — mirrors totalFixedExpenseFor's
// "allocated, not actual" philosophy, scoped to budgets this tag funds, paired with how much of
// that allocation is still unspent (which carries forward rather than disappearing).
export function budgetCapSummaryForTag(
  fixedItems: FixedItem[],
  allTx: Transaction[],
  tag: Tag,
  monthKeyStr: string
): BudgetCapSummary {
  const items = activeBudgetItemsFor(fixedItems, monthKeyStr).filter((f) => f.tag === tag);
  const monthTx = allTx.filter((t) => t.date.startsWith(monthKeyStr));
  let cap = 0;
  let remaining = 0;
  let actualSpent = 0;
  for (const item of items) {
    cap += amountForMonth(item, monthKeyStr);
    const status = computeBudgetStatus(item, monthTx, monthKeyStr);
    remaining += status.remaining + computeBudgetCarryover(item, allTx, monthKeyStr);
    actualSpent += status.spent;
  }
  return { cap, remaining, actualSpent };
}

export interface ScheduledBudgetTransfer {
  item: FixedItem;
  date: string; // YYYY-MM-DD
  amount: number;
}

// Budgets don't auto-generate a real transaction (their cap isn't an actual bill), but the money
// still leaves the funding tag's account on a set day each month — surfaced here purely for display
// (calendar day markers) so that commitment is visible without being a real, summable transaction.
export function scheduledBudgetTransfersFor(fixedItems: FixedItem[], monthKeyStr: string): ScheduledBudgetTransfer[] {
  return activeBudgetItemsFor(fixedItems, monthKeyStr).map((item) => ({
    item,
    date: `${monthKeyStr}-${String(clampDayInMonth(monthKeyStr, item.dayOfMonth)).padStart(2, "0")}`,
    amount: amountForMonth(item, monthKeyStr),
  }));
}

const SAVINGS_CATEGORY = "저축/투자";

export interface FlatSavingsItem {
  item: FixedItem;
  monthlyAmount: number; // this month's committed amount
  cumulative: number; // sum of every actual transaction generated for this item so far
}

// Flat (non-budget) fixed expenses earmarked as savings — e.g. a recurring 적금 bill. Unlike a
// dedicated SavingsAccount (which projects from a schedule), the cumulative total here is the real
// sum of every auto-generated transaction actually posted for this item so far.
export function computeFlatSavingsItems(fixedItems: FixedItem[], allTx: Transaction[], monthKeyStr: string): FlatSavingsItem[] {
  return fixedItems
    .filter(
      (f) =>
        f.type === "expense" &&
        f.active &&
        !isBudgetItem(f) &&
        f.category === SAVINGS_CATEGORY &&
        f.startMonth <= monthKeyStr &&
        (!f.endMonth || f.endMonth >= monthKeyStr)
    )
    .map((item) => ({
      item,
      monthlyAmount: amountForMonth(item, monthKeyStr),
      cumulative: allTx.filter((t) => t.isFixed && t.fixedItemId === item.id).reduce((s, t) => s + t.amount, 0),
    }));
}

// Unspent money currently sitting across every active budget (this month's leftover + carryover),
// summed regardless of tag — allocated but not yet spent, and not gone even if unused this month.
export function totalBudgetSurplusFor(fixedItems: FixedItem[], allTx: Transaction[], monthKeyStr: string): number {
  const items = activeBudgetItemsFor(fixedItems, monthKeyStr);
  const monthTx = allTx.filter((t) => t.date.startsWith(monthKeyStr));
  return items.reduce(
    (s, item) => s + computeBudgetStatus(item, monthTx, monthKeyStr).remaining + computeBudgetCarryover(item, allTx, monthKeyStr),
    0
  );
}

// Cumulative (cap - spent) across every month from the item's start up to (not including)
// beforeMonthKey — a running surplus/deficit carried in from prior months. Needs every
// transaction the item could have matched historically, not just the current month's.
export function computeBudgetCarryover(item: FixedItem, allTx: Transaction[], beforeMonthKey: string): number {
  const initial = item.initialCarryover ?? 0;
  if (item.startMonth >= beforeMonthKey) return initial;
  let carry = initial;
  let cursor = dayjs(`${item.startMonth}-01`);
  const endExclusive = dayjs(`${beforeMonthKey}-01`);
  while (cursor.isBefore(endExclusive, "month")) {
    const mk = monthKey(cursor);
    if (!item.endMonth || mk <= item.endMonth) {
      const monthTx = allTx.filter((t) => t.date.startsWith(mk));
      carry += computeBudgetStatus(item, monthTx, mk).remaining;
    }
    cursor = cursor.add(1, "month");
  }
  return carry;
}
