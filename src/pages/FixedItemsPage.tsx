import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import type { FixedItem } from "../types";
import { formatKRW } from "../lib/format";
import { TAG_LABEL } from "../lib/categories";
import { isBudgetItem, totalFixedExpenseFor } from "../lib/budgets";
import { dayjs, monthKey } from "../lib/date";
import FixedItemModal from "../components/FixedItemModal";

export default function FixedItemsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FixedItem | undefined>(undefined);

  const items = useLiveQuery(() => db.fixedItems.toArray(), []);
  const currentMonthKey = monthKey(dayjs());

  const incomeItems = (items ?? []).filter((i) => i.type === "income");
  const flatExpenseItems = (items ?? []).filter((i) => i.type === "expense" && !isBudgetItem(i));
  const budgetItems = (items ?? []).filter((i) => i.type === "expense" && isBudgetItem(i));
  const totalFixedExpense = totalFixedExpenseFor(items ?? [], currentMonthKey);
  const totalFixedIncome = incomeItems.filter((i) => i.active).reduce((s, i) => s + i.amount, 0);

  function openAdd() {
    setEditing(undefined);
    setModalOpen(true);
  }
  function openEdit(item: FixedItem) {
    setEditing(item);
    setModalOpen(true);
  }
  async function toggleActive(item: FixedItem) {
    if (item.id == null) return;
    await db.fixedItems.update(item.id, { active: !item.active });
  }
  async function toggleShowOnCalendar(item: FixedItem) {
    if (item.id == null) return;
    await db.fixedItems.update(item.id, { showOnCalendar: item.showOnCalendar === false });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h1 className="text-base font-bold">고정 지출/수입 관리</h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            매달 지정한 날짜에 캘린더·대시보드에 자동으로 반영돼요. 예산형 항목은 실제 지출로 차감돼요.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
        >
          + 고정 항목 추가
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="text-xs text-[var(--text-muted)]">월 고정 수입 합계</div>
          <div className="mt-1 text-lg font-bold" style={{ color: "var(--income)" }}>
            {formatKRW(totalFixedIncome)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-[var(--text-muted)]">월 고정 지출/예산 합계</div>
          <div className="mt-1 text-lg font-bold" style={{ color: "var(--expense)" }}>
            {formatKRW(totalFixedExpense)}
          </div>
        </div>
      </div>

      <FixedGroup title="고정 수입" items={incomeItems} onEdit={openEdit} onToggle={toggleActive} accent="var(--income)" />
      <FixedGroup title="고정 지출" items={flatExpenseItems} onEdit={openEdit} onToggle={toggleActive} accent="var(--expense)" />
      <FixedGroup
        title="예산형 고정 지출"
        items={budgetItems}
        onEdit={openEdit}
        onToggle={toggleActive}
        accent="var(--fixed)"
        onToggleCalendar={toggleShowOnCalendar}
        emptyText="등록된 예산이 없어요"
      />

      {modalOpen && <FixedItemModal editing={editing} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function FixedGroup({
  title,
  items,
  onEdit,
  onToggle,
  accent,
  onToggleCalendar,
  emptyText = "등록된 항목이 없어요",
}: {
  title: string;
  items: FixedItem[];
  onEdit: (item: FixedItem) => void;
  onToggle: (item: FixedItem) => void;
  accent: string;
  onToggleCalendar?: (item: FixedItem) => void;
  emptyText?: string;
}) {
  return (
    <div className="card p-4">
      <h2 className="mb-2 text-sm font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-muted)]">{emptyText}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border)]">
          {items.map((item) => {
            const isBudget = isBudgetItem(item);
            return (
            <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
              <button type="button" onClick={() => onEdit(item)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ color: `var(--tag-${item.tag})`, background: `color-mix(in srgb, var(--tag-${item.tag}) 12%, transparent)` }}
                >
                  {TAG_LABEL[item.tag]}
                </span>
                <div className="min-w-0">
                  <div className={`truncate text-sm font-medium ${item.active ? "" : "text-[var(--text-muted)] line-through"}`}>
                    {item.name}
                  </div>
                  <div className="truncate text-xs text-[var(--text-muted)]">
                    매달 {item.dayOfMonth}일 · {isBudget ? (item.budgetCategories ?? []).join(", ") : item.category}
                  </div>
                </div>
              </button>
              <span className="shrink-0 text-sm font-semibold" style={{ color: item.active ? accent : "var(--text-muted)" }}>
                {formatKRW(item.amount)}
              </span>
              {onToggleCalendar && (
                <button
                  type="button"
                  onClick={() => onToggleCalendar(item)}
                  aria-label={item.showOnCalendar === false ? "달력에 표시하기" : "달력에서 숨기기"}
                  className={`shrink-0 rounded-full p-1.5 ${
                    item.showOnCalendar === false
                      ? "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                      : "text-[var(--accent)] hover:bg-[var(--accent-bg)]"
                  }`}
                >
                  {item.showOnCalendar === false ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggle(item)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  item.active
                    ? "bg-[var(--surface-2)] text-[var(--text-secondary)]"
                    : "bg-[var(--accent-bg)] text-[var(--accent)]"
                }`}
              >
                {item.active ? "사용중" : "중지됨"}
              </button>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
      <path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
      <path
        d="M2 2l12 12M6.5 6.7A2 2 0 0 0 8 10a2 2 0 0 0 1.4-.6M4 4.4C2.4 5.5 1 8 1 8s2.5 5 7 5c1.1 0 2.1-.3 2.9-.8M12 5.1C13.4 5.9 15 8 15 8s-.6 1.2-1.7 2.3"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
