export type TxType = "expense" | "income";
export type Tag = "husband" | "wife" | "joint";

export interface Transaction {
  id?: number;
  date: string; // YYYY-MM-DD
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  tag: Tag;
  isFixed: boolean;
  fixedItemId?: number;
  // number = explicit budget link (overrides category match); null = opt out; unset = auto category match.
  budgetItemId?: number | null;
  createdAt: number;
}

export interface AmountHistoryEntry {
  month: string; // YYYY-MM, first month this amount applies from
  amount: number;
}

export interface FixedItem {
  id?: number;
  name: string;
  type: TxType;
  amount: number; // current/latest amount — always equal to amountHistory's last entry when history exists
  // Past amounts by effective month, sorted ascending. Editing `amount` records a new entry here
  // instead of overwriting history, so months before the change keep reading their original value.
  amountHistory?: AmountHistoryEntry[];
  dayOfMonth: number; // 1-31, unused when budgetCategories is set
  category: string;
  // When set (expense only), this is a budget cap for these categories, not a flat bill — no transaction auto-generates.
  budgetCategories?: string[];
  // Budget items only: a pre-existing balance (e.g. real "통장 쪼개기" money saved before this
  // budget was created) folded into the carryover once, from startMonth onward.
  initialCarryover?: number;
  tag: Tag;
  startMonth: string; // YYYY-MM, first month this applies
  endMonth?: string; // YYYY-MM, last month this applies (inclusive), undefined = ongoing
  active: boolean;
  showOnCalendar?: boolean; // budget items only; default true when unset
  // Income items only: this month's paycheck funds NEXT month's living expenses, so it counts
  // toward next month's budgeting total instead of the month it actually lands in.
  fundsNextMonth?: boolean;
  memo?: string;
}

export interface Category {
  id?: number;
  type: TxType;
  name: string;
  order: number;
}

export interface SavingsAccount {
  id?: number;
  name: string;
  tag: Tag;
  monthlyAmount: number;
  startDate: string; // YYYY-MM-DD, first deposit date
  maturityDate: string; // YYYY-MM-DD
  active: boolean;
  memo?: string;
}

export type AccountKind = "asset" | "liability";

export interface Account {
  id?: number;
  name: string;
  kind: AccountKind;
  category: string; // 예금/적금/투자/현금/부동산 or 대출/카드빚/전세자금대출 etc
  balance: number;
  memo?: string;
  updatedAt: number;
}

