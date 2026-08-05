import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import { dayjs, monthKey } from "../lib/date";
import { formatKRW } from "../lib/format";
import { isCommittedTransaction } from "../lib/budgets";
import BarTrendChart from "./charts/BarTrendChart";

export default function VariableSpendPaceCard() {
  const tx = useLiveQuery(() => db.transactions.toArray(), []);
  const fixedItems = useLiveQuery(() => db.fixedItems.toArray(), []);

  const data = useMemo(() => {
    if (!tx) return null;
    const today = dayjs();
    const daysInMonth = today.daysInMonth();
    const daysElapsed = today.date();

    const months = Array.from({ length: 6 }, (_, i) => today.subtract(5 - i, "month"));
    const monthlyVariable = months.map((m) => {
      const mk = monthKey(m);
      const value = tx
        .filter((t) => t.type === "expense" && t.date.startsWith(mk) && !isCommittedTransaction(t, fixedItems ?? []))
        .reduce((s, t) => s + t.amount, 0);
      return { label: m.format("M월"), value };
    });

    const curVariable = monthlyVariable[monthlyVariable.length - 1].value;
    const lastMonthVariable = monthlyVariable[monthlyVariable.length - 2]?.value ?? null;
    const dailyPace = daysElapsed > 0 ? curVariable / daysElapsed : 0;
    const projected = Math.round(dailyPace * daysInMonth);

    return { daysElapsed, daysInMonth, curVariable, lastMonthVariable, projected, monthlyVariable };
  }, [tx, fixedItems]);

  if (!data || data.monthlyVariable.every((m) => m.value === 0)) return null;

  const diffPct =
    data.lastMonthVariable && data.lastMonthVariable > 0
      ? Math.round(((data.projected - data.lastMonthVariable) / data.lastMonthVariable) * 100)
      : null;

  return (
    <div className="card p-4">
      <h2 className="mb-3 text-sm font-bold">이번달 변동지출 페이스</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <PaceStat label={`오늘까지 (${data.daysElapsed}/${data.daysInMonth}일)`} value={data.curVariable} color="var(--expense)" />
        <PaceStat label="이 속도면 말일 예상" value={data.projected} color="var(--text-primary)" />
        {diffPct !== null && (
          <div className="rounded-lg bg-[var(--surface-2)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">지난달 총액 대비</div>
            <div className="mt-0.5 text-sm font-bold" style={{ color: diffPct > 0 ? "var(--critical)" : "var(--good)" }}>
              {diffPct > 0 ? "+" : ""}
              {diffPct}%
            </div>
          </div>
        )}
      </div>
      <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">최근 6개월 변동지출 추이</div>
      <BarTrendChart
        labels={data.monthlyVariable.map((m) => m.label)}
        series={[{ key: "variable", label: "변동지출", color: "var(--expense)", values: data.monthlyVariable.map((m) => m.value) }]}
        height={140}
      />
    </div>
  );
}

function PaceStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface-2)] p-3">
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="mt-0.5 text-sm font-bold" style={{ color }}>
        {formatKRW(value)}
      </div>
    </div>
  );
}
