import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import { dayjs, monthKey } from "../lib/date";
import { getFlowRange, shiftFlowAnchor, type FlowMode } from "../lib/flowRange";
import { computeFlowForTag, type PersonFlow } from "../lib/flow";
import {
  budgetCapSummaryForTag,
  computeFlatSavingsItems,
  filterTxForBudgetRange,
  totalBudgetSurplusFor,
  type BudgetCapSummary,
  type FlatSavingsItem,
} from "../lib/budgets";
import { computeSavingsProgress, type SavingsProgress } from "../lib/savings";
import { formatKRW } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";
import type { SavingsAccount, Tag } from "../types";
import SavingsAccountModal from "../components/SavingsAccountModal";

type FlowWithCap = PersonFlow & {
  budgetRemaining?: number;
  // Real spend against budgets this tag doesn't own but that redirect here (only ever meaningful
  // for "joint", since every budget-matched purchase attributes to joint regardless of who funds
  // the cap) — informational only, never folded into fixedExpense/net so family totals can't double-count.
  redirectedActualSpend?: number;
};

// In month mode, a budget's full cap counts as committed the moment it's allocated — same
// "regardless of actual spend" rule the calendar/dashboard already apply — with whatever's left
// (this month's remainder + carryover) surfaced separately since that part rolls forward, not gone.
function applyBudgetCap(flow: PersonFlow, cap: BudgetCapSummary | null): FlowWithCap {
  if (!cap) return flow;
  const fixedExpense = flow.flatFixedExpense + cap.cap;
  return {
    ...flow,
    budgetFixedExpense: cap.cap,
    fixedExpense,
    net: flow.income - fixedExpense - flow.variableExpense,
    budgetRemaining: cap.remaining,
    redirectedActualSpend: flow.budgetFixedExpense - cap.actualSpent,
  };
}

const MODE_LABEL: Record<FlowMode | "all", string> = {
  day: "일",
  week: "주",
  month: "월",
  year: "년",
  all: "전체",
};

export default function FlowPage() {
  const [mode, setMode] = useState<FlowMode | "all">("month");
  const [anchor, setAnchor] = useState(() => dayjs());
  const [savingsModalOpen, setSavingsModalOpen] = useState(false);
  const [editingSavings, setEditingSavings] = useState<SavingsAccount | undefined>(undefined);

  const savingsAccounts = useLiveQuery(() => db.savingsAccounts.toArray(), []);
  const activeSavings = (savingsAccounts ?? []).filter((a) => a.active);
  const savingsProgress = useMemo(() => activeSavings.map((a) => computeSavingsProgress(a)), [activeSavings]);
  const totalAccrued = useMemo(() => savingsProgress.reduce((s, p) => s + p.accrued, 0), [savingsProgress]);

  const fixedItems = useLiveQuery(() => db.fixedItems.toArray(), []);
  const allTx = useLiveQuery(() => db.transactions.toArray(), []);

  // 총 자산 is a snapshot as of right now, independent of the day/week/month/year/전체 filter below.
  const nowMonthKey = monthKey(dayjs());
  const flatSavingsItems = useMemo(
    () => computeFlatSavingsItems(fixedItems ?? [], allTx ?? [], nowMonthKey),
    [fixedItems, allTx, nowMonthKey]
  );
  const totalFlatSavings = useMemo(() => flatSavingsItems.reduce((s, f) => s + f.cumulative, 0), [flatSavingsItems]);
  const totalMonthlySavings = useMemo(
    () => activeSavings.reduce((s, a) => s + a.monthlyAmount, 0) + flatSavingsItems.reduce((s, f) => s + f.monthlyAmount, 0),
    [activeSavings, flatSavingsItems]
  );
  const totalSavingsAssets = totalAccrued + totalFlatSavings;
  const totalBudgetSurplus = useMemo(
    () => totalBudgetSurplusFor(fixedItems ?? [], allTx ?? [], nowMonthKey),
    [fixedItems, allTx, nowMonthKey]
  );

  function openAddSavings() {
    setEditingSavings(undefined);
    setSavingsModalOpen(true);
  }
  function openEditSavings(account: SavingsAccount) {
    setEditingSavings(account);
    setSavingsModalOpen(true);
  }

  const range = mode === "all" ? null : getFlowRange(mode, anchor);

  // Income counts toward the period it funds, not necessarily the one it landed in — a paycheck
  // marked "다음 달 생활비 기준" shifts forward one month, so this filters allTx (already fetched
  // in full above) by budgeting date rather than re-querying a plain real-date range.
  const tx = useMemo(() => {
    if (!range) return allTx ?? [];
    return filterTxForBudgetRange(allTx ?? [], fixedItems ?? [], range.start, range.end);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- range is a fresh object each render; its start/end/mode already cover it
  }, [allTx, fixedItems, range?.start, range?.end, mode]);

  const capMonthKey = mode === "month" ? monthKey(anchor) : null;
  const capSummaries = useMemo(
    () =>
      capMonthKey
        ? {
            husband: budgetCapSummaryForTag(fixedItems ?? [], allTx ?? [], "husband", capMonthKey),
            wife: budgetCapSummaryForTag(fixedItems ?? [], allTx ?? [], "wife", capMonthKey),
            joint: budgetCapSummaryForTag(fixedItems ?? [], allTx ?? [], "joint", capMonthKey),
          }
        : null,
    [capMonthKey, fixedItems, allTx]
  );

  const husband = useMemo(
    () => applyBudgetCap(computeFlowForTag("husband", tx ?? [], fixedItems ?? []), capSummaries?.husband ?? null),
    [tx, fixedItems, capSummaries]
  );
  const wife = useMemo(
    () => applyBudgetCap(computeFlowForTag("wife", tx ?? [], fixedItems ?? []), capSummaries?.wife ?? null),
    [tx, fixedItems, capSummaries]
  );
  const joint = useMemo(
    () => applyBudgetCap(computeFlowForTag("joint", tx ?? [], fixedItems ?? []), capSummaries?.joint ?? null),
    [tx, fixedItems, capSummaries]
  );

  const family = useMemo(() => {
    const income = husband.income + wife.income + joint.income;
    const fixedExpense = husband.fixedExpense + wife.fixedExpense + joint.fixedExpense;
    const variableExpense = husband.variableExpense + wife.variableExpense + joint.variableExpense;
    return { income, fixedExpense, variableExpense, net: income - fixedExpense - variableExpense };
  }, [husband, wife, joint]);

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex gap-1 rounded-full bg-[var(--surface-2)] p-1">
          {(["day", "week", "month", "year", "all"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setAnchor(dayjs());
              }}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                mode === m ? "bg-[var(--surface-1)] text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)]"
              }`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        {range && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAnchor((a) => shiftFlowAnchor(mode as FlowMode, a, -1))}
              className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
              aria-label="이전"
            >
              <Chevron dir="left" />
            </button>
            <span className="min-w-[10rem] text-center text-sm font-semibold">{range.label}</span>
            <button
              type="button"
              onClick={() => setAnchor((a) => shiftFlowAnchor(mode as FlowMode, a, 1))}
              className="rounded-full p-1.5 hover:bg-[var(--surface-2)]"
              aria-label="다음"
            >
              <Chevron dir="right" />
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="총 수입" value={family.income} color="var(--income)" />
        <StatTile label="총 고정지출" value={family.fixedExpense} color="var(--fixed)" />
        <StatTile label="총 변동지출" value={family.variableExpense} color="var(--expense)" />
        <StatTile label="총 순액" value={family.net} color="var(--text-primary)" />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <FlowCard tag="husband" flow={husband} />
        <FlowCard tag="wife" flow={wife} />
        <FlowCard tag="joint" flow={joint} isJoint />
      </div>

      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">총 자산</h2>
          <button type="button" onClick={openAddSavings} className="shrink-0 text-xs font-semibold text-[var(--accent)]">
            + 적금 추가
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-[var(--text-muted)]">총 적금 자산</div>
            <div className="mt-0.5 text-lg font-bold" style={{ color: "var(--income)" }}>
              {formatKRW(totalSavingsAssets)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">매월 저축액</div>
            <div className="mt-0.5 text-lg font-bold" style={{ color: "var(--fixed)" }}>
              {formatKRW(totalMonthlySavings)}
            </div>
          </div>
        </div>

        {savingsProgress.length === 0 && flatSavingsItems.length === 0 ? (
          <p className="py-4 text-center text-sm text-[var(--text-muted)]">등록된 적금이 없어요</p>
        ) : (
          <div className="flex flex-col gap-3">
            {savingsProgress.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">적금 계좌</div>
                <ul className="flex flex-col divide-y divide-[var(--border)]">
                  {savingsProgress.map((p) => (
                    <SavingsRow key={p.account.id} progress={p} onEdit={() => openEditSavings(p.account)} />
                  ))}
                </ul>
              </div>
            )}
            {flatSavingsItems.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">고정 적금</div>
                <ul className="flex flex-col divide-y divide-[var(--border)]">
                  {flatSavingsItems.map((f) => (
                    <FlatSavingsRow key={f.item.id} flat={f} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-3 text-sm">
          <span className="text-[var(--text-secondary)]">
            남는 잉여자금
            <span className="ml-1.5 text-xs text-[var(--text-muted)]">(예산에서 안 쓰고 남아 이월되는 돈)</span>
          </span>
          <span className="font-semibold" style={{ color: totalBudgetSurplus >= 0 ? "var(--income)" : "var(--critical)" }}>
            {totalBudgetSurplus >= 0 ? "+" : ""}
            {formatKRW(totalBudgetSurplus)}
          </span>
        </div>
      </div>

      {savingsModalOpen && <SavingsAccountModal editing={editingSavings} onClose={() => setSavingsModalOpen(false)} />}
    </div>
  );
}

function FlatSavingsRow({ flat }: { flat: FlatSavingsItem }) {
  const { item, monthlyAmount, cumulative } = flat;
  const color = `var(--tag-${item.tag})`;
  return (
    <li className="flex items-center justify-between gap-2 py-2.5">
      <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}
        >
          {TAG_LABEL[item.tag]}
        </span>
        <span className="truncate">{item.name}</span>
        <span className="shrink-0 text-xs text-[var(--text-muted)]">매월 {formatKRW(monthlyAmount)}</span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-[var(--text-secondary)]">{formatKRW(cumulative)} 누적</span>
    </li>
  );
}

function SavingsRow({ progress, onEdit }: { progress: SavingsProgress; onEdit: () => void }) {
  const { account, accrued, targetTotal, pct, daysToMaturity, matured } = progress;
  const color = `var(--tag-${account.tag})`;
  return (
    <li className="py-2.5">
      <button type="button" onClick={onEdit} className="flex w-full flex-col gap-1.5 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
            <span
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}
            >
              {TAG_LABEL[account.tag]}
            </span>
            <span className="truncate">{account.name}</span>
          </span>
          <span className="shrink-0 text-xs font-semibold text-[var(--text-secondary)]">
            {matured ? "만기 완료" : `만기까지 D-${daysToMaturity}`}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--income)" }} />
        </div>
        <div className="text-[11px] text-[var(--text-muted)]">
          {formatKRW(accrued)} / {formatKRW(targetTotal)} 누적
        </div>
      </button>
    </li>
  );
}

function FlowCard({ tag, flow, isJoint }: { tag: Tag; flow: FlowWithCap; isJoint?: boolean }) {
  const color = `var(--tag-${tag})`;
  // 공동통장 pays for every budget's real purchases regardless of which tag funds the cap, so its
  // card folds that redirected spend into what's shown here — display only, flow.net (family-safe)
  // never includes it, since it's already counted once under the funding tag's own cap.
  const redirected = isJoint ? (flow.redirectedActualSpend ?? 0) : 0;
  const displayBudgetFixedExpense = flow.budgetFixedExpense + redirected;
  const displayFixedExpense = flow.fixedExpense + redirected;
  const totalExpense = displayFixedExpense + flow.variableExpense;
  const displayNet = flow.income - displayFixedExpense - flow.variableExpense;
  const showIncomeRows = !isJoint || flow.income > 0;

  return (
    <div className="card p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        {TAG_LABEL[tag]} {isJoint ? "지출" : "흐름"}
      </h2>
      <div className="flex flex-col gap-2 text-sm">
        {showIncomeRows && (
          <Row label={isJoint ? "공동 수입" : "월급(수입)"} value={flow.income} color="var(--income)" />
        )}
        <Row
          label="고정지출"
          value={-displayFixedExpense}
          color="var(--fixed)"
          note={flow.savings > 0 ? `적금 ${formatKRW(flow.savings)} 포함` : undefined}
        />
        {displayFixedExpense > 0 && (
          <div className="-mt-1 flex flex-col gap-1 pl-3 text-xs">
            <SubRow
              label="예산형 고정지출"
              value={displayBudgetFixedExpense}
              note={
                isJoint && redirected > 0
                  ? { text: `남편·아내 통장에서 이체받아 사용 ${formatKRW(redirected)}`, color: "var(--text-muted)" }
                  : flow.budgetRemaining != null && flow.budgetFixedExpense > 0
                    ? flow.budgetRemaining >= 0
                      ? { text: `남은 예산 ${formatKRW(flow.budgetRemaining)} (누적, 다음달로 이월)`, color: "var(--income)" }
                      : { text: `예산 ${formatKRW(-flow.budgetRemaining)} 초과 (다음달로 이월)`, color: "var(--critical)" }
                    : undefined
              }
            />
            <SubRow label="고정지출" value={flow.flatFixedExpense} />
          </div>
        )}
        <Row label="변동지출" value={-flow.variableExpense} color="var(--expense)" />
        <div className="mt-1 flex items-center justify-between border-t border-[var(--border)] pt-2 text-sm font-bold">
          <span>{showIncomeRows ? "남는 돈" : "합계 지출"}</span>
          <span style={{ color: showIncomeRows ? (displayNet >= 0 ? "var(--income)" : "var(--critical)") : "var(--expense)" }}>
            {showIncomeRows ? (displayNet >= 0 ? "+" : "") + formatKRW(displayNet) : formatKRW(totalExpense)}
          </span>
        </div>
      </div>
    </div>
  );
}

function SubRow({ label, value, note }: { label: string; value: number; note?: { text: string; color: string } }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-[var(--text-muted)]">
        <span>└ {label}</span>
        <span>-{formatKRW(value)}</span>
      </div>
      {note && (
        <div className="pl-3 font-medium" style={{ color: note.color }}>
          {note.text}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, color, note }: { label: string; value: number; color: string; note?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--text-secondary)]">
        {label}
        {note && <span className="ml-1.5 text-xs text-[var(--text-muted)]">({note})</span>}
      </span>
      <span className="font-semibold" style={{ color }}>
        {value >= 0 ? "+" : "-"}
        {formatKRW(Math.abs(value))}
      </span>
    </div>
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
