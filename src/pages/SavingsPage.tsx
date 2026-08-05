import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import { dayjs, monthKey } from "../lib/date";
import { formatKRW } from "../lib/format";
import { isCommittedTransaction } from "../lib/budgets";
import VariableSpendPaceCard from "../components/VariableSpendPaceCard";

interface MonthRow {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  cumulative: number;
}

export default function SavingsPage() {
  const tx = useLiveQuery(() => db.transactions.toArray(), []);
  const fixedItems = useLiveQuery(() => db.fixedItems.toArray(), []);

  const currentMonthKey = monthKey(dayjs());

  const monthRows = useMemo<MonthRow[]>(() => {
    if (!tx || tx.length === 0) {
      return [{ key: currentMonthKey, label: dayjs().format("YYYY년 M월"), income: 0, expense: 0, net: 0, cumulative: 0 }];
    }
    const earliest = tx.reduce((min, t) => (t.date < min ? t.date : min), tx[0].date);
    const map = new Map<string, { income: number; expense: number }>();
    for (const t of tx) {
      const mk = t.date.slice(0, 7);
      const cur = map.get(mk) ?? { income: 0, expense: 0 };
      if (t.type === "income") cur.income += t.amount;
      else cur.expense += t.amount;
      map.set(mk, cur);
    }
    const rows: MonthRow[] = [];
    let cursor = dayjs(earliest).startOf("month");
    const end = dayjs().startOf("month");
    let cumulative = 0;
    while (cursor.isBefore(end) || cursor.isSame(end, "month")) {
      const mk = monthKey(cursor);
      const entry = map.get(mk) ?? { income: 0, expense: 0 };
      const net = entry.income - entry.expense;
      cumulative += net;
      rows.push({ key: mk, label: cursor.format("YYYY년 M월"), income: entry.income, expense: entry.expense, net, cumulative });
      cursor = cursor.add(1, "month");
    }
    return rows.reverse();
  }, [tx, currentMonthKey]);

  const currentRow = monthRows.find((r) => r.key === currentMonthKey) ?? monthRows[0];
  const pastRows = monthRows.filter((r) => r.key !== currentMonthKey);
  const totalPot = monthRows[0]?.cumulative ?? 0;

  const fixedIncomeThisMonth = useMemo(() => {
    return (fixedItems ?? [])
      .filter((f) => f.type === "income" && f.active && f.startMonth <= currentMonthKey && (!f.endMonth || f.endMonth >= currentMonthKey))
      .reduce((s, f) => s + f.amount, 0);
  }, [fixedItems, currentMonthKey]);

  const monthExpenseSplit = useMemo(() => {
    const monthExpenses = (tx ?? []).filter((t) => t.type === "expense" && t.date.startsWith(currentMonthKey));
    let fixed = 0;
    let variable = 0;
    for (const t of monthExpenses) {
      if (isCommittedTransaction(t, fixedItems ?? [])) fixed += t.amount;
      else variable += t.amount;
    }
    return { fixed, variable };
  }, [tx, fixedItems, currentMonthKey]);

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-6 text-center">
        <div className="text-xs font-medium text-[var(--text-muted)]">우리 저금통 (누적)</div>
        <div className="mt-1 text-3xl font-bold" style={{ color: totalPot >= 0 ? "var(--income)" : "var(--critical)" }}>
          {formatKRW(totalPot)}
        </div>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">매달 수입에서 지출을 뺀 금액이 계속 쌓여요</p>
      </div>

      <VariableSpendPaceCard />

      <div className="card p-4">
        <h2 className="mb-3 text-sm font-bold">{currentRow.label} · 이번달</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MiniStat label="고정 수입" value={fixedIncomeThisMonth} color="var(--income)" />
          <MiniStat label="고정 지출" value={monthExpenseSplit.fixed} color="var(--fixed)" />
          <MiniStat label="변동 지출" value={monthExpenseSplit.variable} color="var(--expense)" />
          <MiniStat label="이번달 남은금액" value={currentRow.net} color={currentRow.net >= 0 ? "var(--income)" : "var(--critical)"} />
        </div>
      </div>

      <div className="card p-4">
        <h2 className="mb-3 text-sm font-bold">지난 달 내역</h2>
        {pastRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--text-muted)]">아직 지난 달 기록이 없어요</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {pastRows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-sm font-medium">{r.label}</span>
                <div className="flex items-center gap-4 text-xs">
                  <span style={{ color: "var(--income)" }}>+{formatKRW(r.income)}</span>
                  <span style={{ color: "var(--expense)" }}>-{formatKRW(r.expense)}</span>
                  <span className="w-24 text-right font-semibold" style={{ color: r.net >= 0 ? "var(--income)" : "var(--critical)" }}>
                    {r.net >= 0 ? "+" : ""}
                    {formatKRW(r.net)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface-2)] p-3">
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="mt-0.5 text-sm font-bold" style={{ color }}>
        {formatKRW(value)}
      </div>
    </div>
  );
}
