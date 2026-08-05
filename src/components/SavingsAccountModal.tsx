import { useState } from "react";
import { addSavingsAccount, deleteSavingsAccount, updateSavingsAccount } from "../lib/savingsAccounts";
import type { SavingsAccount, Tag } from "../types";
import { TAG_LABEL } from "../lib/categories";
import { dayjs, todayStr } from "../lib/date";
import Modal from "./Modal";
import AmountInput from "./AmountInput";

export default function SavingsAccountModal({
  editing,
  onClose,
}: {
  editing?: SavingsAccount;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [monthlyAmount, setMonthlyAmount] = useState(editing ? String(editing.monthlyAmount) : "");
  const [tag, setTag] = useState<Tag>(editing?.tag ?? "joint");
  const [startDate, setStartDate] = useState(editing?.startDate ?? todayStr());
  const [maturityDate, setMaturityDate] = useState(editing?.maturityDate ?? dayjs().add(1, "year").format("YYYY-MM-DD"));
  const [memo, setMemo] = useState(editing?.memo ?? "");
  const [saving, setSaving] = useState(false);

  const canSave = !!name.trim() && !!monthlyAmount && !!startDate && !!maturityDate && maturityDate > startDate;

  async function handleSave() {
    const numAmount = Number(monthlyAmount.replace(/[^0-9]/g, ""));
    if (!numAmount || numAmount <= 0 || !canSave) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        tag,
        monthlyAmount: numAmount,
        startDate,
        maturityDate,
        active: editing?.active ?? true,
        memo,
      };
      if (editing?.id != null) {
        await updateSavingsAccount(editing.id, payload);
      } else {
        await addSavingsAccount(payload);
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
      await deleteSavingsAccount(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} title={editing ? "적금 수정" : "적금 추가"}>
      <div className="flex flex-col gap-4">
        <Field label="이름">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 청년희망적금, 내집마련적금"
            className="input"
          />
        </Field>

        <Field label="월 납입액">
          <AmountInput value={monthlyAmount} onChange={setMonthlyAmount} />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="시작일">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
          </Field>
          <Field label="만기일">
            <input type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} className="input" />
          </Field>
        </div>
        {maturityDate <= startDate && (
          <p className="-mt-2 text-xs text-[var(--critical)]">만기일은 시작일보다 뒤여야 해요</p>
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
            disabled={saving || !canSave}
            className="flex-1 rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {editing ? "수정 완료" : "저장"}
          </button>
        </div>
      </div>
    </Modal>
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
