import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import { computeBudgetCarryover, computeBudgetStatus, isBudgetItem } from "../lib/budgets";
import { formatKRW } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";

export default function BudgetOverviewCard({ monthKey }: { monthKey: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const fixedItems = useLiveQuery(() => db.fixedItems.toArray(), []);
  const monthTx = useLiveQuery(
    () => db.transactions.where("date").between(`${monthKey}-01`, `${monthKey}-31`, true, true).toArray(),
    [monthKey]
  );
  const allTx = useLiveQuery(() => db.transactions.toArray(), []);

  const budgetItems = (fixedItems ?? []).filter(
    (f) =>
      f.type === "expense" &&
      f.active &&
      f.showOnCalendar !== false &&
      isBudgetItem(f) &&
      f.startMonth <= monthKey &&
      (!f.endMonth || f.endMonth >= monthKey)
  );

  const rows = useMemo(
    () =>
      budgetItems.map((item) => {
        const status = computeBudgetStatus(item, monthTx ?? [], monthKey);
        const carryover = computeBudgetCarryover(item, allTx ?? [], monthKey);
        return { item, status, carryover, cumulative: status.remaining + carryover };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [budgetItems.map((i) => i.id).join(","), monthTx, allTx, monthKey]
  );
  const totalCumulative = useMemo(() => rows.reduce((s, r) => s + r.cumulative, 0), [rows]);

  if (budgetItems.length === 0) return null;

  return (
    <div className="card p-4">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="mb-1 flex w-full items-center justify-between"
      >
        <h2 className="text-sm font-bold">이번달 예산</h2>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          className={`text-[var(--text-muted)] transition-transform ${collapsed ? "-rotate-90" : ""}`}
        >
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="mb-3 flex items-baseline gap-1.5">
        <span className="text-lg font-bold" style={{ color: "var(--fixed)" }}>
          {formatKRW(totalCumulative)}
        </span>
        <span className="text-xs text-[var(--text-muted)]">현재 누적 합산 금액 (이번달 잔액 + 이월)</span>
      </div>
      {!collapsed && (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {rows.map(({ item, status, carryover }) => {
          const over = status.remaining < 0;
          return (
            <div key={item.id} className="rounded-lg bg-[var(--surface-2)] p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                  <span
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ color: `var(--tag-${item.tag})`, background: `color-mix(in srgb, var(--tag-${item.tag}) 12%, transparent)` }}
                  >
                    {TAG_LABEL[item.tag]}
                  </span>
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold" style={{ color: over ? "var(--critical)" : "var(--fixed)" }}>
                  {over ? `${formatKRW(-status.remaining)} 초과` : `${formatKRW(status.remaining)} 남음`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-1)]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${status.pct}%`, background: over ? "var(--critical)" : "var(--fixed)" }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {formatKRW(status.spent)} / {formatKRW(item.amount)} 사용
                </div>
                {carryover !== 0 && (
                  <div className="text-[11px] font-medium" style={{ color: "var(--critical)" }}>
                    이월 {carryover > 0 ? "+" : ""}
                    {formatKRW(carryover)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
