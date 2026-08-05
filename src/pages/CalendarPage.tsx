import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import { buildMonthGrid, dayjs, monthKey, todayStr, WEEKDAY_LABELS } from "../lib/date";
import { ensureFixedTransactionsForMonth } from "../lib/fixedItems";
import { getRange } from "../lib/dashboardRange";
import { formatKRW, formatKRWShort } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";
import {
  filterTxForBudgetRange,
  isCommittedTransaction,
  scheduledBudgetTransfersFor,
  totalFixedExpenseFor,
  type ScheduledBudgetTransfer,
} from "../lib/budgets";
import { useTransactionModal } from "../context/TransactionModalContext";
import BudgetOverviewCard from "../components/BudgetOverviewCard";
import type { Transaction } from "../types";

type PanelScope = "day" | "week" | "month";
const SCOPE_LABEL: Record<PanelScope, string> = { day: "일", week: "주", month: "월" };

export default function CalendarPage() {
  const [month, setMonth] = useState(() => dayjs().startOf("month"));
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [scope, setScope] = useState<PanelScope>("day");
  const { openAdd, openEdit } = useTransactionModal();
  const mKey = monthKey(month);

  useEffect(() => {
    ensureFixedTransactionsForMonth(mKey);
  }, [mKey]);

  const monthTx = useLiveQuery(
    () =>
      db.transactions
        .where("date")
        .between(`${mKey}-01`, `${mKey}-31`, true, true)
        .toArray(),
    [mKey]
  );
  const fixedItems = useLiveQuery(() => db.fixedItems.toArray(), []);

  // Widened by a month so income flagged "다음 달 생활비 기준" (funds next month) can be pulled in
  // from the prior month — only used for the top income figure, never dayTotals/scopedTx, which
  // must keep showing each transaction on its real date.
  const prevMonthKey = monthKey(month.subtract(1, "month"));
  const incomeWideTx = useLiveQuery(
    () => db.transactions.where("date").between(`${prevMonthKey}-01`, `${mKey}-31`, true, true).toArray(),
    [prevMonthKey, mKey]
  );

  const dayTotals = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>();
    for (const t of monthTx ?? []) {
      const cur = map.get(t.date) ?? { income: 0, expense: 0 };
      if (t.type === "income") cur.income += t.amount;
      else cur.expense += t.amount;
      map.set(t.date, cur);
    }
    return map;
  }, [monthTx]);

  const monthSummary = useMemo(() => {
    let varExpense = 0;
    for (const t of monthTx ?? []) {
      if (t.type !== "income" && !isCommittedTransaction(t, fixedItems ?? [])) {
        varExpense += t.amount;
      }
    }
    // Income counts toward the month it funds, not necessarily the month it landed in — a paycheck
    // marked "다음 달 생활비 기준" shifts forward one month, so this reads from the widened query.
    const income = filterTxForBudgetRange(incomeWideTx ?? [], fixedItems ?? [], `${mKey}-01`, `${mKey}-31`)
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    // Fixed expense is the committed total (flat bills + every active budget's cap), not what's
    // actually been spent so far — so it reads the same all month, matching 고정 지출/수입 화면.
    const fixedExpense = totalFixedExpenseFor(fixedItems ?? [], mKey);
    return { income, fixedExpense, varExpense, net: income - fixedExpense - varExpense };
  }, [monthTx, incomeWideTx, fixedItems, mKey]);

  // Budgets never generate a real transaction, but the funding tag's money still commits on a set
  // day each month — surfaced here purely for display, never folded into monthTx/dayTotals sums.
  const transfers = useMemo(() => scheduledBudgetTransfersFor(fixedItems ?? [], mKey), [fixedItems, mKey]);
  const transfersByDate = useMemo(() => {
    const map = new Map<string, ScheduledBudgetTransfer[]>();
    for (const tr of transfers) {
      const list = map.get(tr.date) ?? [];
      list.push(tr);
      map.set(tr.date, list);
    }
    return map;
  }, [transfers]);

  const grid = useMemo(() => buildMonthGrid(month), [month]);

  const weekBuckets = useMemo(() => getRange("week", month).buckets, [month]);
  const activeWeek = useMemo(
    () => weekBuckets.find((b) => selectedDate >= b.start && selectedDate <= b.end) ?? weekBuckets[0],
    [weekBuckets, selectedDate]
  );

  const scopedTx = useMemo(() => {
    const all = monthTx ?? [];
    const list =
      scope === "day"
        ? all.filter((t) => t.date === selectedDate)
        : scope === "week"
          ? all.filter((t) => t.date >= activeWeek.start && t.date <= activeWeek.end)
          : all;
    return [...list].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date.localeCompare(b.date)));
  }, [monthTx, scope, selectedDate, activeWeek]);

  const scopedGroups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of scopedTx) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return [...map.entries()];
  }, [scopedTx]);

  const scopedTransfers = useMemo(() => {
    return scope === "day"
      ? transfers.filter((t) => t.date === selectedDate)
      : scope === "week"
        ? transfers.filter((t) => t.date >= activeWeek.start && t.date <= activeWeek.end)
        : transfers;
  }, [transfers, scope, selectedDate, activeWeek]);

  const scopedTransfersByDate = useMemo(() => {
    const map = new Map<string, ScheduledBudgetTransfer[]>();
    for (const tr of scopedTransfers) {
      const list = map.get(tr.date) ?? [];
      list.push(tr);
      map.set(tr.date, list);
    }
    return map;
  }, [scopedTransfers]);

  const unifiedDates = useMemo(() => {
    const set = new Set<string>([...scopedGroups.map(([d]) => d), ...scopedTransfersByDate.keys()]);
    return [...set].sort();
  }, [scopedGroups, scopedTransfersByDate]);

  const scopeSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of scopedTx) {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, net: income - expense };
  }, [scopedTx]);

  const panelTitle =
    scope === "day"
      ? dayjs(selectedDate).format("M월 D일 (ddd)")
      : scope === "week"
        ? `${activeWeek.label} (${dayjs(activeWeek.start).format("M/D")}~${dayjs(activeWeek.end).format("M/D")})`
        : month.format("M월 전체");

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonth((m) => m.subtract(1, "month"))}
              className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
              aria-label="이전 달"
            >
              <Chevron dir="left" />
            </button>
            <div className="relative w-32 text-center text-lg font-bold hover:text-[var(--accent)]">
              <span className="pointer-events-none">{month.format("YYYY년 M월")}</span>
              <input
                type="date"
                value={selectedDate}
                onClick={(e) => e.currentTarget.showPicker?.()}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setSelectedDate(e.target.value);
                  setMonth(dayjs(e.target.value).startOf("month"));
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="날짜 선택"
              />
            </div>
            <button
              type="button"
              onClick={() => setMonth((m) => m.add(1, "month"))}
              className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
              aria-label="다음 달"
            >
              <Chevron dir="right" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label="수입" value={monthSummary.income} color="var(--income)" />
            <SummaryStat label="고정 지출" value={monthSummary.fixedExpense} color="var(--fixed)" />
            <SummaryStat label="변동 지출" value={monthSummary.varExpense} color="var(--expense)" />
            <SummaryStat label="순액" value={monthSummary.net} color="var(--text-primary)" />
          </div>
        </div>

        <BudgetOverviewCard monthKey={mKey} />

        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border)] text-center text-xs font-semibold text-[var(--text-muted)]">
            {WEEKDAY_LABELS.map((w, i) => (
              <div
                key={w}
                className="py-2"
                style={i === 0 ? { color: "var(--expense)" } : i === 6 ? { color: "var(--income)" } : undefined}
              >
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {grid.map(({ date, inMonth }) => {
              const key = date.format("YYYY-MM-DD");
              const totals = dayTotals.get(key);
              const isToday = key === todayStr();
              const isSelected = key === selectedDate;
              return (
                <div key={key} className="relative">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(key)}
                    className={`flex min-h-[76px] w-full flex-col items-start gap-0.5 border-b border-r border-[var(--border)] p-1.5 text-left transition last:border-r-0 sm:min-h-[92px] sm:p-2 ${
                      inMonth ? "" : "opacity-35"
                    } ${isSelected ? "bg-[var(--accent-bg)]" : "hover:bg-[var(--surface-2)]"}`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-medium ${
                        isToday ? "bg-[var(--accent)] text-white" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {date.date()}
                    </span>
                    <div className="flex flex-col gap-0.5 text-[10px] leading-tight sm:text-[11px]">
                      {totals?.income ? (
                        <span style={{ color: "var(--income)" }}>+{formatKRWShort(totals.income)}</span>
                      ) : null}
                      {totals?.expense ? (
                        <span style={{ color: "var(--expense)" }}>-{formatKRWShort(totals.expense)}</span>
                      ) : null}
                      {transfersByDate.get(key)?.length ? (
                        <span
                          className="rounded border border-dashed px-1"
                          style={{ borderColor: "var(--fixed)", color: "var(--fixed)" }}
                        >
                          이체 -
                          {formatKRWShort(transfersByDate.get(key)!.reduce((s, t) => s + t.amount, 0))}
                        </span>
                      ) : null}
                    </div>
                  </button>
                  {inMonth && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAdd(key);
                      }}
                      aria-label={`${date.format("M월 D일")}에 추가`}
                      className="absolute right-0.5 top-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--accent)] sm:h-5 sm:w-5"
                    >
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                        <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card p-4 lg:sticky lg:top-[132px]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex gap-1 rounded-full bg-[var(--surface-2)] p-1">
            {(["day", "week", "month"] as PanelScope[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  scope === s ? "bg-[var(--surface-1)] text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)]"
                }`}
              >
                {SCOPE_LABEL[s]}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => openAdd(selectedDate)}
            className="shrink-0 text-xs font-semibold text-[var(--accent)]"
          >
            + 추가
          </button>
        </div>

        <h3 className="text-sm font-bold text-[var(--text-primary)]">{panelTitle}</h3>

        {scopedTx.length > 0 && (
          <div className="mt-1.5 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-[var(--text-muted)]">
              수입 <span className="font-semibold" style={{ color: "var(--income)" }}>+{formatKRW(scopeSummary.income)}</span>
            </span>
            <span className="text-[var(--text-muted)]">
              지출 <span className="font-semibold" style={{ color: "var(--expense)" }}>-{formatKRW(scopeSummary.expense)}</span>
            </span>
            <span className="text-[var(--text-muted)]">
              순액{" "}
              <span className="font-semibold" style={{ color: scopeSummary.net >= 0 ? "var(--income)" : "var(--critical)" }}>
                {scopeSummary.net >= 0 ? "+" : ""}
                {formatKRW(scopeSummary.net)}
              </span>
            </span>
          </div>
        )}

        {scopedTx.length === 0 && scopedTransfers.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <p className="text-sm text-[var(--text-muted)]">아직 등록된 내역이 없어요</p>
            <button
              type="button"
              onClick={() => openAdd(selectedDate)}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
            >
              + 내역 추가하기
            </button>
          </div>
        ) : scope === "day" ? (
          <ul className="mt-2 flex max-h-[45vh] flex-col divide-y divide-[var(--border)] overflow-y-auto">
            {(scopedTransfersByDate.get(selectedDate) ?? []).map((tr) => (
              <TransferRow key={tr.item.id} tr={tr} />
            ))}
            {scopedTx.map((t) => (
              <TxRow key={t.id} t={t} onClick={() => openEdit(t)} />
            ))}
          </ul>
        ) : (
          <div className="mt-2 flex max-h-[45vh] flex-col gap-3 overflow-y-auto">
            {unifiedDates.map((date) => {
              const list = scopedGroups.find(([d]) => d === date)?.[1] ?? [];
              const dayTransfers = scopedTransfersByDate.get(date) ?? [];
              return (
                <div key={date}>
                  <div className="mb-1 text-xs font-semibold text-[var(--text-muted)]">
                    {dayjs(date).format("M월 D일 (ddd)")}
                  </div>
                  <ul className="flex flex-col divide-y divide-[var(--border)]">
                    {dayTransfers.map((tr) => (
                      <TransferRow key={tr.item.id} tr={tr} />
                    ))}
                    {list.map((t) => (
                      <TxRow key={t.id} t={t} onClick={() => openEdit(t)} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function TransferRow({ tr }: { tr: ScheduledBudgetTransfer }) {
  return (
    <li className="flex items-center justify-between gap-2 border-dashed py-2.5 opacity-80">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ color: `var(--tag-${tr.item.tag})`, background: `color-mix(in srgb, var(--tag-${tr.item.tag}) 12%, transparent)` }}
        >
          {TAG_LABEL[tr.item.tag]}
        </span>
        <span className="truncate text-sm text-[var(--text-primary)]">{tr.item.name} 예산 이체</span>
        <span className="shrink-0 rounded-md border border-dashed border-[var(--fixed)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fixed)]">
          예정
        </span>
      </div>
      <span className="shrink-0 text-sm font-semibold" style={{ color: "var(--fixed)" }}>
        -{formatKRW(tr.amount)}
      </span>
    </li>
  );
}

function TxRow({ t, onClick }: { t: Transaction; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-2 py-2.5 text-left">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ color: `var(--tag-${t.tag})`, background: `color-mix(in srgb, var(--tag-${t.tag}) 12%, transparent)` }}
          >
            {TAG_LABEL[t.tag]}
          </span>
          <span className="truncate text-sm text-[var(--text-primary)]">{t.category}</span>
          {t.isFixed && (
            <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              고정
            </span>
          )}
          {t.memo && <span className="truncate text-xs text-[var(--text-muted)]">{t.memo}</span>}
        </div>
        <span className="shrink-0 text-sm font-semibold" style={{ color: t.type === "income" ? "var(--income)" : "var(--expense)" }}>
          {t.type === "income" ? "+" : "-"}
          {formatKRW(t.amount)}
        </span>
      </button>
    </li>
  );
}

function SummaryStat({ label, value, color, note }: { label: string; value: number; color: string; note?: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface-2)] p-3">
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="mt-0.5 text-sm font-bold" style={{ color }}>
        {formatKRW(value)}
      </div>
      {note && <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{note}</div>}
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
