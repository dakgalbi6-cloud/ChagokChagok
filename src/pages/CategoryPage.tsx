import { useMemo, useState } from "react";
import { useTransactions } from "../lib/transactions";
import { useFixedItems } from "../lib/fixedItems";
import { dayjs } from "../lib/date";
import { shiftSinglePeriod, singlePeriod, type PeriodType } from "../lib/dashboardRange";
import { formatKRW } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";
import { effectiveTagFor, isCommittedTransaction } from "../lib/budgets";
import { useTransactionModal } from "../context/TransactionModalContext";
import type { Tag, Transaction } from "../types";

const PERIOD_LABEL: Record<PeriodType, string> = { day: "일", week: "주", month: "월", year: "년" };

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

interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
}

export default function CategoryPage() {
  const [periodType, setPeriodType] = useState<PeriodType>("month");
  const [anchor, setAnchor] = useState(() => dayjs());
  const [tagFilter, setTagFilter] = useState<TagFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const { openEdit } = useTransactionModal();

  const period = useMemo(() => singlePeriod(periodType, anchor), [periodType, anchor]);
  const tx = useTransactions((q) => q.gte("date", period.start).lte("date", period.end), [period.start, period.end]);
  const fixedItems = useFixedItems();

  const expenseTx = useMemo(() => {
    return (tx ?? []).filter((t) => {
      if (t.type !== "expense") return false;
      if (tagFilter !== "all" && effectiveTagFor(t, fixedItems ?? []) !== tagFilter) return false;
      const committed = isCommittedTransaction(t, fixedItems ?? []);
      if (typeFilter === "fixed" && !committed) return false;
      if (typeFilter === "variable" && committed) return false;
      return true;
    });
  }, [tx, fixedItems, tagFilter, typeFilter]);

  const totalExpense = useMemo(() => expenseTx.reduce((s, t) => s + t.amount, 0), [expenseTx]);

  const categoryTotals = useMemo<CategoryTotal[]>(() => {
    const map = new Map<string, CategoryTotal>();
    for (const t of expenseTx) {
      const cur = map.get(t.category) ?? { category: t.category, amount: 0, count: 0 };
      cur.amount += t.amount;
      cur.count += 1;
      map.set(t.category, cur);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [expenseTx]);

  const txByCategory = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of expenseTx) {
      const list = map.get(t.category) ?? [];
      list.push(t);
      map.set(t.category, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));
    }
    return map;
  }, [expenseTx]);

  function changePeriodType(p: PeriodType) {
    setPeriodType(p);
    setAnchor(dayjs());
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex gap-1 rounded-full bg-[var(--surface-2)] p-1">
          {(Object.keys(PERIOD_LABEL) as PeriodType[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => changePeriodType(p)}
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
            onClick={() => setAnchor((a) => shiftSinglePeriod(periodType, a, -1))}
            className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
            aria-label="이전"
          >
            <Chevron dir="left" />
          </button>
          <span className="min-w-[9rem] text-center text-sm font-semibold">{period.label}</span>
          <button
            type="button"
            onClick={() => setAnchor((a) => shiftSinglePeriod(periodType, a, 1))}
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

      <div className="card p-4">
        <div className="text-xs text-[var(--text-muted)]">총 지출</div>
        <div className="mt-1 text-lg font-bold" style={{ color: "var(--expense)" }}>
          {formatKRW(totalExpense)}
        </div>
      </div>

      <div className="card p-4">
        <h2 className="mb-1 text-sm font-bold">카테고리별 지출</h2>
        <p className="mb-3 text-xs text-[var(--text-muted)]">카테고리를 눌러 상세 내역을 볼 수 있어요.</p>
        {categoryTotals.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">이 기간엔 지출 내역이 없어요</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {categoryTotals.map((c) => (
              <CategoryRow
                key={c.category}
                data={c}
                total={totalExpense}
                expanded={expanded === c.category}
                onToggle={() => setExpanded((cur) => (cur === c.category ? null : c.category))}
                transactions={txByCategory.get(c.category) ?? []}
                onEditTx={openEdit}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CategoryRow({
  data,
  total,
  expanded,
  onToggle,
  transactions,
  onEditTx,
}: {
  data: CategoryTotal;
  total: number;
  expanded: boolean;
  onToggle: () => void;
  transactions: Transaction[];
  onEditTx: (t: Transaction) => void;
}) {
  const pct = total === 0 ? 0 : (data.amount / total) * 100;
  return (
    <li className="py-2.5">
      <button type="button" onClick={onToggle} className="flex w-full flex-col gap-1.5 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
            <span className={`shrink-0 text-[var(--text-muted)] transition-transform ${expanded ? "rotate-90" : ""}`}>
              <ChevronRightIcon />
            </span>
            <span className="truncate">{data.category}</span>
            <span className="shrink-0 text-xs font-normal text-[var(--text-muted)]">{data.count}건</span>
          </span>
          <span className="shrink-0 text-sm font-semibold" style={{ color: "var(--expense)" }}>
            {formatKRW(data.amount)}
          </span>
        </div>
        <div className="flex items-center gap-2 pl-[18px]">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--expense)" }} />
          </div>
          <span className="w-9 shrink-0 text-right text-[11px] text-[var(--text-muted)]">{pct.toFixed(0)}%</span>
        </div>
      </button>
      {expanded && (
        <ul className="mt-2 flex flex-col divide-y divide-[var(--border)] border-t border-[var(--border)] pl-[18px]">
          {transactions.map((t) => (
            <TxDrillRow key={t.id} t={t} onClick={() => onEditTx(t)} />
          ))}
        </ul>
      )}
    </li>
  );
}

function TxDrillRow({ t, onClick }: { t: Transaction; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-2 py-2 text-left">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-xs text-[var(--text-muted)]">{dayjs(t.date).format("M/D")}</span>
          <span
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ color: `var(--tag-${t.tag})`, background: `color-mix(in srgb, var(--tag-${t.tag}) 12%, transparent)` }}
          >
            {TAG_LABEL[t.tag]}
          </span>
          {t.isFixed && (
            <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              고정
            </span>
          )}
          {t.memo && <span className="truncate text-xs text-[var(--text-muted)]">{t.memo}</span>}
        </div>
        <span className="shrink-0 text-sm font-semibold" style={{ color: "var(--expense)" }}>
          -{formatKRW(t.amount)}
        </span>
      </button>
    </li>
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

function ChevronRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M6 3.5l5 4.5-5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
