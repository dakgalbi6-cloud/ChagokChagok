import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTransactions } from "../lib/transactions";
import { useFixedItems } from "../lib/fixedItems";
import { dayjs } from "../lib/date";
import { bucketTooltipLabel, getRange, shiftAnchor, type PeriodType } from "../lib/dashboardRange";
import { formatKRW } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";
import type { FixedItem, Tag, Transaction } from "../types";
import { budgetDateFor, effectiveTagFor, filterTxForBudgetRange, isCommittedTransaction } from "../lib/budgets";
import BarTrendChart, { type TrendSeries } from "../components/charts/BarTrendChart";
import RankedBarList from "../components/charts/RankedBarList";

const PERIOD_LABEL: Record<PeriodType, string> = {
  day: "일별",
  week: "주별",
  month: "월별",
  year: "연도별",
};

type TagFilter = "all" | Tag;
type TypeFilter = "all" | "fixed" | "variable";

const TAG_FILTERS: { key: TagFilter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "husband", label: TAG_LABEL.husband },
  { key: "wife", label: TAG_LABEL.wife },
  { key: "joint", label: TAG_LABEL.joint },
];

const TYPE_FILTERS: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "fixed", label: "고정" },
  { key: "variable", label: "변동" },
];

export default function DashboardPage() {
  const [periodType, setPeriodType] = useState<PeriodType>("month");
  const [anchor, setAnchor] = useState(() => dayjs());
  const [tagFilter, setTagFilter] = useState<TagFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");

  const range = useMemo(() => getRange(periodType, anchor), [periodType, anchor]);

  // Widened by a month so income flagged "다음 달 생활비 기준" (funds next month) can be pulled in
  // from just before the range — filterTxForBudgetRange below trims it back to the real range.
  const wideRangeStart = dayjs(range.rangeStart).subtract(1, "month").format("YYYY-MM-DD");
  const tx = useTransactions((q) => q.gte("date", wideRangeStart).lte("date", range.rangeEnd), [wideRangeStart, range.rangeEnd]);
  const fixedItems = useFixedItems();

  const filteredTx = useMemo(() => {
    const inRange = filterTxForBudgetRange(tx ?? [], fixedItems ?? [], range.rangeStart, range.rangeEnd);
    return inRange.filter((t) => {
      if (tagFilter !== "all" && effectiveTagFor(t, fixedItems ?? []) !== tagFilter) return false;
      const committed = isCommittedTransaction(t, fixedItems ?? []);
      if (typeFilter === "fixed" && !committed) return false;
      if (typeFilter === "variable" && committed) return false;
      return true;
    });
  }, [tx, fixedItems, tagFilter, typeFilter, range.rangeStart, range.rangeEnd]);

  const fixedVsVariable = useMemo(
    () => computeFixedVsVariable(filteredTx, fixedItems ?? []),
    [filteredTx, fixedItems]
  );

  const summary = useMemo(() => {
    const income = fixedVsVariable.fixedIncome + fixedVsVariable.varIncome;
    const expense = fixedVsVariable.fixedExpense + fixedVsVariable.varExpense;
    return { income, expense, net: income - expense };
  }, [fixedVsVariable]);

  const trend = useMemo(() => {
    const income = new Array(range.buckets.length).fill(0);
    const expense = new Array(range.buckets.length).fill(0);
    for (const t of filteredTx) {
      // Income buckets by the month it funds (see budgetDateFor); everything else by its real date.
      const bucketDate = t.type === "income" ? budgetDateFor(t, fixedItems ?? []) : t.date;
      const idx = range.buckets.findIndex((b) => bucketDate >= b.start && bucketDate <= b.end);
      if (idx === -1) continue;
      if (t.type === "income") income[idx] += t.amount;
      else expense[idx] += t.amount;
    }
    const series: TrendSeries[] = [
      { key: "income", label: "수입", color: "var(--income)", values: income },
      { key: "expense", label: "지출", color: "var(--expense)", values: expense },
    ];
    return series;
  }, [filteredTx, range.buckets, fixedItems]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTx) {
      if (t.type !== "expense") continue;
      map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
    }
    const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
    if (sorted.length <= 8) return sorted;
    const top = sorted.slice(0, 7);
    const restSum = sorted.slice(7).reduce((s, i) => s + i.value, 0);
    return [...top, { label: "기타", value: restSum }];
  }, [filteredTx]);

  const tagBreakdown = useMemo(() => {
    const map: Record<Tag, number> = { husband: 0, wife: 0, joint: 0 };
    for (const t of filteredTx) {
      if (t.type !== "expense") continue;
      map[effectiveTagFor(t, fixedItems ?? [])] += t.amount;
    }
    return map;
  }, [filteredTx, fixedItems]);

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex gap-1 rounded-full bg-[var(--surface-2)] p-1">
          {(Object.keys(PERIOD_LABEL) as PeriodType[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPeriodType(p);
                setAnchor(dayjs());
              }}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                periodType === p ? "bg-[var(--surface-1)] text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)]"
              }`}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchor((a) => shiftAnchor(periodType, a, -1))}
            className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
            aria-label="이전"
          >
            <Chevron dir="left" />
          </button>
          <span className="min-w-[9rem] text-center text-sm font-semibold">{range.navLabel}</span>
          <button
            type="button"
            onClick={() => setAnchor((a) => shiftAnchor(periodType, a, 1))}
            className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
            aria-label="다음"
          >
            <Chevron dir="right" />
          </button>
        </div>
      </div>

      <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <FilterGroup label="태그">
          {TAG_FILTERS.map((f) => (
            <FilterChip key={f.key} active={tagFilter === f.key} onClick={() => setTagFilter(f.key)}>
              {f.label}
            </FilterChip>
          ))}
        </FilterGroup>
        <FilterGroup label="구분">
          {TYPE_FILTERS.map((f) => (
            <FilterChip key={f.key} active={typeFilter === f.key} onClick={() => setTypeFilter(f.key)}>
              {f.label}
            </FilterChip>
          ))}
        </FilterGroup>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="수입" value={summary.income} color="var(--income)" />
        <StatTile label="고정 지출" value={fixedVsVariable.fixedExpense} color="var(--fixed)" />
        <StatTile label="변동 지출" value={fixedVsVariable.varExpense} color="var(--expense)" />
        <StatTile label="순액" value={summary.net} color="var(--text-primary)" />
      </div>
      <p className="-mt-2 px-1 text-xs text-[var(--text-muted)]">
        변동 지출은 고정 청구·예산 카테고리에 잡히지 않은 순수 재량 지출이에요.
      </p>

      <div className="card p-4">
        <h2 className="mb-3 text-sm font-bold">수입/지출 추이</h2>
        <BarTrendChart
          labels={range.buckets.map((b) => b.label)}
          tooltipLabels={range.buckets.map((b) => bucketTooltipLabel(periodType, b))}
          series={trend}
        />
      </div>

      {typeFilter === "all" && (
        <div className="card p-4">
          <h2 className="mb-3 text-sm font-bold">수입 구성</h2>
          <FixedVariableBar label="수입" fixed={fixedVsVariable.fixedIncome} variable={fixedVsVariable.varIncome} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">카테고리별 지출</h2>
            <Link to="/category" className="text-xs font-medium text-[var(--accent)]">
              전체보기 →
            </Link>
          </div>
          <RankedBarList items={categoryBreakdown} color="var(--expense)" />
        </div>
        {tagFilter === "all" && (
          <div className="card p-4">
            <h2 className="mb-3 text-sm font-bold">태그별 지출</h2>
            <div className="flex flex-col gap-3">
              {(["husband", "wife", "joint"] as Tag[]).map((t) => (
                <div key={t} className="flex items-center justify-between rounded-lg bg-[var(--surface-2)] px-3 py-2.5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--tag-${t})` }} />
                    {TAG_LABEL[t]}
                  </span>
                  <span className="text-sm font-semibold" style={{ color: `var(--tag-${t})` }}>
                    {formatKRW(tagBreakdown[t])}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function computeFixedVsVariable(tx: Transaction[], fixedItems: FixedItem[]) {
  let fixedIncome = 0;
  let varIncome = 0;
  let fixedExpense = 0;
  let varExpense = 0;
  for (const t of tx) {
    if (t.type === "income") {
      if (t.isFixed) fixedIncome += t.amount;
      else varIncome += t.amount;
    } else {
      if (isCommittedTransaction(t, fixedItems)) fixedExpense += t.amount;
      else varExpense += t.amount;
    }
  }
  return { fixedIncome, varIncome, fixedExpense, varExpense };
}

function FixedVariableBar({ label, fixed, variable }: { label: string; fixed: number; variable: number }) {
  const total = fixed + variable;
  const fixedPct = total === 0 ? 0 : (fixed / total) * 100;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--text-primary)]">{label}</span>
        <span className="text-[var(--text-secondary)]">
          <span style={{ color: "var(--fixed)" }}>고정 {formatKRW(fixed)}</span>
          {" · "}
          <span className="text-[var(--text-muted)]">변동 {formatKRW(variable)}</span>
        </span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
        {total === 0 ? null : (
          <>
            <div style={{ width: `${fixedPct}%`, background: "var(--fixed)" }} />
            <div style={{ width: `${100 - fixedPct}%`, background: "var(--variable)" }} />
          </>
        )}
      </div>
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <div className="flex gap-1">{children}</div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
        active
          ? "border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]"
          : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
      }`}
    >
      {children}
    </button>
  );
}

function StatTile({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-[var(--text-muted)]">{label}</div>
      <div className="mt-1 text-lg font-bold" style={{ color }}>
        {formatKRW(value)}
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path
        d={dir === "left" ? "M11 4l-5 5 5 5" : "M7 4l5 5-5 5"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
