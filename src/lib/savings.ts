import type { SavingsAccount } from "../types";
import { dayjs, type Dayjs } from "./date";

export interface SavingsProgress {
  account: SavingsAccount;
  depositsMade: number;
  totalDeposits: number;
  accrued: number;
  targetTotal: number;
  pct: number;
  daysToMaturity: number;
  matured: boolean;
}

// Deposits land on the same day-of-month as startDate, once a month, up to and including cap.
function countDeposits(start: Dayjs, cap: Dayjs): number {
  if (cap.isBefore(start, "day")) return 0;
  let count = 0;
  let cursor = start;
  while (!cursor.isAfter(cap, "day")) {
    count++;
    cursor = cursor.add(1, "month");
  }
  return count;
}

export function computeSavingsProgress(account: SavingsAccount, asOf: Dayjs = dayjs()): SavingsProgress {
  const start = dayjs(account.startDate);
  const maturity = dayjs(account.maturityDate);
  const cappedNow = asOf.isAfter(maturity) ? maturity : asOf;
  const depositsMade = countDeposits(start, cappedNow);
  const totalDeposits = countDeposits(start, maturity);
  const accrued = depositsMade * account.monthlyAmount;
  const targetTotal = totalDeposits * account.monthlyAmount;
  return {
    account,
    depositsMade,
    totalDeposits,
    accrued,
    targetTotal,
    pct: targetTotal > 0 ? Math.min(100, (accrued / targetTotal) * 100) : 0,
    daysToMaturity: maturity.diff(asOf, "day"),
    matured: !asOf.isBefore(maturity, "day"),
  };
}
