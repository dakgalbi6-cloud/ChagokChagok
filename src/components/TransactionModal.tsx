import { useEffect, useMemo, useState } from "react";
import { addTransaction, deleteTransaction, updateTransaction } from "../lib/transactions";
import { useFixedItems } from "../lib/fixedItems";
import type { Tag, Transaction, TxType } from "../types";
import { TAG_LABEL, useCategoryNames } from "../lib/categories";
import { activeBudgetItemsFor } from "../lib/budgets";
import Modal from "./Modal";
import AmountInput from "./AmountInput";
import CategoryManagerModal from "./CategoryManagerModal";

type BudgetSelection = number | "none" | "auto";

export default function TransactionModal({
  defaultDate,
  editing,
  onClose,
}: {
  defaultDate: string;
  editing?: Transaction;
  onClose: () => void;
}) {
  const [type, setType] = useState<TxType>(editing?.type ?? "expense");
  const [date, setDate] = useState(editing?.date ?? defaultDate);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [category, setCategory] = useState(editing?.category ?? "");
  const [tag, setTag] = useState<Tag>(editing?.tag ?? "joint");
  const [memo, setMemo] = useState(editing?.memo ?? "");
  const [budgetSelection, setBudgetSelection] = useState<BudgetSelection>(
    editing?.budgetItemId === null ? "none" : editing?.budgetItemId ?? "auto"
  );
  const [saving, setSaving] = useState(false);
  const [managingCategories, setManagingCategories] = useState(false);

  const fixedItems = useFixedItems();
  const activeBudgets = useMemo(
    () => activeBudgetItemsFor(fixedItems ?? [], date.slice(0, 7)),
    [fixedItems, date]
  );
  const autoMatch = activeBudgets.find((b) => b.budgetCategories?.includes(category));
  const selectedBudget = typeof budgetSelection === "number" ? activeBudgets.find((b) => b.id === budgetSelection) : undefined;
  const effectiveBudget = selectedBudget ?? (budgetSelection === "auto" ? autoMatch : undefined);

  const expenseCategories = useCategoryNames("expense");
  const incomeCategories = useCategoryNames("income");
  const categories = type === "expense" ? expenseCategories : incomeCategories;
  const categoryOptions = useMemo(
    () => (selectedBudget?.budgetCategories?.length ? selectedBudget.budgetCategories : categories),
    [selectedBudget, categories]
  );

  useEffect(() => {
    if (categoryOptions.length > 0 && !categoryOptions.includes(category)) {
      setCategory(categoryOptions[0]);
    }
  }, [categoryOptions, category]);

  function handleTypeChange(next: TxType) {
    setType(next);
    const nextList = next === "expense" ? expenseCategories : incomeCategories;
    if (nextList.length > 0 && !nextList.includes(category)) setCategory(nextList[0]);
  }

  async function handleSave() {
    const numAmount = Number(amount.replace(/[^0-9]/g, ""));
    if (!numAmount || numAmount <= 0) return;
    setSaving(true);
    try {
      const budgetItemId: number | null | undefined =
        type !== "expense" || budgetSelection === "auto"
          ? undefined
          : budgetSelection === "none"
            ? null
            : budgetSelection;
      if (editing?.id != null) {
        await updateTransaction(editing.id, {
          date,
          type,
          amount: numAmount,
          category,
          tag,
          memo,
          budgetItemId,
        });
      } else {
        await addTransaction({
          date,
          type,
          amount: numAmount,
          category,
          tag,
          memo,
          budgetItemId,
          isFixed: false,
          createdAt: Date.now(),
        });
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
      await deleteTransaction(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Modal onClose={onClose} title={editing ? "내역 수정" : "내역 추가"}>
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
            지출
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
            수입
          </button>
        </div>

        <Field label="날짜">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input"
          />
        </Field>

        <Field label="금액">
          <AmountInput value={amount} onChange={setAmount} autoFocus />
        </Field>

        {type === "expense" && activeBudgets.length > 0 && (
          <Field label="예산">
            <select
              value={String(budgetSelection)}
              onChange={(e) => {
                const v = e.target.value;
                setBudgetSelection(v === "auto" || v === "none" ? v : Number(v));
              }}
              className="input"
            >
              <option value="auto">선택</option>
              <optgroup label="예산형 고정지출">
                {activeBudgets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="변동지출">
                <option value="none">변동 지출로 처리</option>
              </optgroup>
            </select>
          </Field>
        )}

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
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {selectedBudget && (
            <span className="text-[11px] text-[var(--text-muted)]">{selectedBudget.name} 예산에 포함된 카테고리만 보여요</span>
          )}
        </label>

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
          {effectiveBudget && (
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {effectiveBudget.name} 예산에 잡히는 지출이라 실제로는 {TAG_LABEL[effectiveBudget.tag]}에서 나간 걸로 계산돼요.
            </p>
          )}
        </Field>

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
            disabled={saving || !amount}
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
