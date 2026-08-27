import { useEffect, useState } from "react";
import { addFixedItem, deleteFixedItem, updateFixedItem } from "../lib/fixedItems";
import { bulkDeleteTransactions, fetchTransactions, updateTransaction } from "../lib/transactions";
import type { AmountHistoryEntry, FixedItem, Tag, TxType } from "../types";
import { TAG_LABEL, useCategoryNames } from "../lib/categories";
import { amountForMonth } from "../lib/budgets";
import { monthKey, dayjs } from "../lib/date";
import { formatKRW } from "../lib/format";
import Modal from "./Modal";
import AmountInput from "./AmountInput";
import CategoryManagerModal from "./CategoryManagerModal";

function formatMonthLabel(m: string): string {
  return dayjs(`${m}-01`).format("YYYY년 M월");
}

export default function FixedItemModal({
  editing,
  onClose,
}: {
  editing?: FixedItem;
  onClose: () => void;
}) {
  const [type, setType] = useState<TxType>(editing?.type ?? "expense");
  const [isBudget, setIsBudget] = useState(!!editing?.budgetCategories?.length);
  const [name, setName] = useState(editing?.name ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [dayOfMonth, setDayOfMonth] = useState(editing?.dayOfMonth ?? 25);
  const [category, setCategory] = useState(editing?.category ?? "");
  const [budgetCategories, setBudgetCategories] = useState<string[]>(editing?.budgetCategories ?? []);
  const [initialCarryover, setInitialCarryover] = useState(editing?.initialCarryover ? String(editing.initialCarryover) : "");
  const [fundsNextMonth, setFundsNextMonth] = useState(!!editing?.fundsNextMonth);
  const [tag, setTag] = useState<Tag>(editing?.tag ?? "joint");
  const [startMonth, setStartMonth] = useState(editing?.startMonth ?? monthKey(dayjs()));
  const [hasEndMonth, setHasEndMonth] = useState(!!editing?.endMonth);
  const [endMonth, setEndMonth] = useState(editing?.endMonth ?? monthKey(dayjs()));
  const [memo, setMemo] = useState(editing?.memo ?? "");
  const [saving, setSaving] = useState(false);
  const [managingCategories, setManagingCategories] = useState(false);
  const currentMonth = monthKey(dayjs());
  const [effectiveMonth, setEffectiveMonth] = useState(
    editing && editing.startMonth > currentMonth ? editing.startMonth : currentMonth
  );

  const expenseCategories = useCategoryNames("expense");
  const incomeCategories = useCategoryNames("income");
  const categories = type === "expense" ? expenseCategories : incomeCategories;

  useEffect(() => {
    if (!isBudget && categories.length > 0 && !categories.includes(category)) {
      setCategory(categories[0]);
    }
  }, [categories, category, isBudget]);

  function handleTypeChange(next: TxType) {
    setType(next);
    if (next === "income") setIsBudget(false);
    else setFundsNextMonth(false);
    const nextList = next === "expense" ? expenseCategories : incomeCategories;
    if (nextList.length > 0 && !nextList.includes(category)) setCategory(nextList[0]);
  }

  function toggleBudgetCategory(c: string) {
    setBudgetCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  const numAmount = Number(amount.replace(/[^0-9]/g, ""));
  const amountChanged = !!editing && numAmount > 0 && numAmount !== editing.amount;
  const canSave = !!amount && !!name.trim() && (isBudget ? budgetCategories.length > 0 : true);

  async function handleSave() {
    if (!numAmount || numAmount <= 0 || !name.trim() || !canSave) return;
    setSaving(true);
    try {
      let amountHistory: AmountHistoryEntry[] | undefined = editing?.amountHistory;
      let finalAmount = numAmount;
      if (amountChanged && editing) {
        const base = editing.amountHistory?.length
          ? editing.amountHistory
          : [{ month: editing.startMonth, amount: editing.amount }];
        amountHistory = [...base.filter((h) => h.month !== effectiveMonth), { month: effectiveMonth, amount: numAmount }].sort(
          (a, b) => a.month.localeCompare(b.month)
        );
        finalAmount = amountForMonth({ ...editing, amountHistory }, currentMonth);
      }
      const payload = {
        name: name.trim(),
        type,
        amount: finalAmount,
        amountHistory,
        dayOfMonth: isBudget ? 1 : dayOfMonth,
        category: isBudget ? budgetCategories[0] : category,
        budgetCategories: isBudget ? budgetCategories : undefined,
        initialCarryover: isBudget ? Number(initialCarryover.replace(/[^0-9]/g, "")) || 0 : undefined,
        fundsNextMonth: type === "income" ? fundsNextMonth : undefined,
        tag,
        startMonth,
        endMonth: hasEndMonth ? endMonth : undefined,
        active: editing?.active ?? true,
        memo,
      };
      if (editing?.id != null) {
        await updateFixedItem(editing.id, payload);
        const wasFlat = !editing.budgetCategories?.length;
        if (isBudget && wasFlat) {
          // Flat → budget: this month's already-generated flat row is now stale, since budgets don't count flat rows.
          const stale = (await fetchTransactions((q) => q.eq("fixed_item_id", editing.id))).filter(
            (t) => t.isFixed && t.date >= `${currentMonth}-01`
          );
          if (stale.length > 0) await bulkDeleteTransactions(stale.map((t) => t.id!));
        } else if (!isBudget && amountChanged && amountHistory) {
          // A flat bill's amount changed: any month from effectiveMonth through now may already have
          // an auto-generated transaction carrying the old amount. Correct it in place so the ledger
          // and the committed total (which reads the same history) never disagree.
          const affected = (await fetchTransactions((q) => q.eq("fixed_item_id", editing.id))).filter(
            (t) => t.isFixed && t.date.slice(0, 7) >= effectiveMonth && t.date.slice(0, 7) <= currentMonth
          );
          for (const t of affected) {
            const correct = amountForMonth({ ...editing, amountHistory }, t.date.slice(0, 7));
            if (t.id != null && t.amount !== correct) {
              await updateTransaction(t.id, { amount: correct });
            }
          }
        }
      } else {
        await addFixedItem(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (editing?.id == null) return;
    setSaving(true);
    try {
      await deleteFixedItem(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <Modal
      onClose={onClose}
      title={
        type === "income"
          ? editing
            ? "월별 수입 수정"
            : "월별 수입 추가"
          : editing
            ? "고정 항목 수정"
            : "고정 항목 추가"
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleTypeChange("expense")}
            className={`rounded-lg border py-2 text-sm font-medium transition ${
              type === "expense"
                ? "border-[var(--expense)] bg-[var(--expense-bg)] text-[var(--expense)]"
                : "border-[var(--border)] text-[var(--text-secondary)]"
            }`}
          >
            고정 지출
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange("income")}
            className={`rounded-lg border py-2 text-sm font-medium transition ${
              type === "income"
                ? "border-[var(--income)] bg-[var(--income-bg)] text-[var(--income)]"
                : "border-[var(--border)] text-[var(--text-secondary)]"
            }`}
          >
            월별 수입
          </button>
        </div>

        {type === "expense" && (
          <Field label="방식">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsBudget(false)}
                className={`rounded-lg border py-2 text-sm font-medium transition ${
                  !isBudget ? "border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
              >
                고정 금액
              </button>
              <button
                type="button"
                onClick={() => setIsBudget(true)}
                className={`rounded-lg border py-2 text-sm font-medium transition ${
                  isBudget ? "border-[var(--fixed)] bg-[var(--fixed-bg)] text-[var(--fixed)]" : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
              >
                예산 한도
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {isBudget
                ? "매달 자동 거래를 만들지 않고, 선택한 카테고리의 실제 지출 합계를 이 금액에서 차감해요."
                : "월세, 통신비처럼 매달 같은 금액이 그대로 자동 등록돼요."}
            </p>
          </Field>
        )}

        <Field label="이름">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isBudget ? "예: 생활비, 경조사비" : "예: 월세, 급여, 넷플릭스"}
            className="input"
          />
        </Field>

        <Field label={isBudget ? "월 예산 금액" : "금액"}>
          <AmountInput value={amount} onChange={setAmount} />
        </Field>

        {amountChanged && (
          <Field label="이 금액은 언제부터 적용할까요?">
            <input
              type="month"
              value={effectiveMonth}
              onChange={(e) => setEffectiveMonth(e.target.value)}
              min={editing?.startMonth}
              className="input"
            />
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {formatMonthLabel(effectiveMonth)}부터 이 금액이 적용돼요. 그 이전 달 기록은 예전 금액 그대로 남아요.
            </p>
          </Field>
        )}

        {editing && (editing.amountHistory?.length ?? 0) > 1 && (
          <AmountHistorySection history={editing.amountHistory ?? []} />
        )}

        {!isBudget && (
          <Field label="매달 날짜">
            <select value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))} className="input">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  매달 {d}일
                </option>
              ))}
            </select>
          </Field>
        )}

        {type === "income" && (
          <label className="flex items-start gap-2 rounded-lg border border-[var(--border)] p-3">
            <input
              type="checkbox"
              checked={fundsNextMonth}
              onChange={(e) => setFundsNextMonth(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="block text-sm font-medium text-[var(--text-secondary)]">다음 달 생활비 기준</span>
              <span className="block text-xs text-[var(--text-muted)]">
                이 달에 들어온 돈으로 다음 달을 산다면 켜두세요. 예를 들어 7월에 들어온 월급은 8월 수입으로 계산돼요.
              </span>
            </span>
          </label>
        )}

        {isBudget ? (
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">포함할 카테고리 (여러 개 선택 가능)</span>
              <button
                type="button"
                onClick={() => setManagingCategories(true)}
                className="text-xs font-medium text-[var(--accent)]"
              >
                관리
              </button>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {expenseCategories.map((c) => {
                const active = budgetCategories.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleBudgetCategory(c)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-[var(--fixed)] bg-[var(--fixed-bg)] text-[var(--fixed)]"
                        : "border-[var(--border)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </label>
        ) : null}

        {isBudget && (
          <Field label="시작 잔액 (선택)">
            <AmountInput value={initialCarryover} onChange={setInitialCarryover} />
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              통장 쪼개기 등으로 이 예산을 만들기 전부터 실제로 모아둔 돈이 있다면 입력하세요. 이월 계산에 한 번만 더해져요.
            </p>
          </Field>
        )}

        {!isBudget && (
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">카테고리</span>
              <button
                type="button"
                onClick={() => setManagingCategories(true)}
                className="text-xs font-medium text-[var(--accent)]"
              >
                관리
              </button>
            </span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}

        <Field label="태그">
          <div className="grid grid-cols-3 gap-2">
            {(["husband", "wife", "joint"] as Tag[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`rounded-lg border py-2 text-sm font-medium transition ${
                  tag === t ? "border-current" : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
                style={tag === t ? { color: `var(--tag-${t})`, background: `color-mix(in srgb, var(--tag-${t}) 12%, transparent)` } : undefined}
              >
                {TAG_LABEL[t]}
              </button>
            ))}
          </div>
          {isBudget && (
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              이 예산에 잡히는 지출은 각 거래에 고른 태그와 상관없이 전부 {TAG_LABEL[tag]}에서 나간 걸로 계산돼요.
            </p>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="시작월">
            <input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
              className="input"
            />
          </Field>
          <Field label="종료월">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={hasEndMonth}
                onChange={(e) => setHasEndMonth(e.target.checked)}
                className="h-4 w-4"
              />
              <input
                type="month"
                value={endMonth}
                onChange={(e) => setEndMonth(e.target.value)}
                disabled={!hasEndMonth}
                className="input disabled:opacity-40"
              />
            </div>
          </Field>
        </div>

        <Field label="메모">
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="메모 (선택)"
            className="input"
          />
        </Field>

        <div className="mt-2 flex gap-2">
          {editing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--critical)] disabled:opacity-50"
            >
              삭제
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !canSave}
            className="flex-1 rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {editing ? "수정 완료" : "저장"}
          </button>
        </div>
      </div>
    </Modal>
    {managingCategories && (
      <CategoryManagerModal type={type} onClose={() => setManagingCategories(false)} />
    )}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      {children}
    </label>
  );
}

function AmountHistorySection({ history }: { history: AmountHistoryEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  const sorted = [...history].sort((a, b) => b.month.localeCompare(a.month));
  const [latest, ...older] = sorted;

  return (
    <div className="rounded-lg bg-[var(--surface-2)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-secondary)]">금액 변경 내역</span>
        {older.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium text-[var(--accent)]"
          >
            {expanded ? "접기" : `이전 내역 더보기 (${older.length})`}
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-1 text-xs">
        <HistoryRow entry={latest} />
      </ul>
      {expanded && older.length > 0 && (
        <ul className="mt-1 flex max-h-32 flex-col gap-1 overflow-y-auto border-t border-[var(--border)] pt-1 text-xs">
          {older.map((h) => (
            <HistoryRow key={h.month} entry={h} />
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryRow({ entry }: { entry: AmountHistoryEntry }) {
  return (
    <li className="flex items-center justify-between">
      <span className="text-[var(--text-muted)]">{formatMonthLabel(entry.month)}부터</span>
      <span className="font-medium text-[var(--text-primary)]">{formatKRW(entry.amount)}</span>
    </li>
  );
}
