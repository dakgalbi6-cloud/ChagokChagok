import { useState } from "react";
import { addAccount, deleteAccount, updateAccount } from "../lib/accounts";
import type { Account, AccountKind } from "../types";
import { ACCOUNT_CATEGORIES } from "../lib/categories";
import Modal from "./Modal";
import AmountInput from "./AmountInput";

export default function AccountModal({ editing, onClose }: { editing?: Account; onClose: () => void }) {
  const [kind, setKind] = useState<AccountKind>(editing?.kind ?? "asset");
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState(editing?.category ?? ACCOUNT_CATEGORIES.asset[0]);
  const [balance, setBalance] = useState(editing ? String(editing.balance) : "");
  const [memo, setMemo] = useState(editing?.memo ?? "");
  const [saving, setSaving] = useState(false);

  const categories = ACCOUNT_CATEGORIES[kind];

  function handleKindChange(next: AccountKind) {
    setKind(next);
    if (!ACCOUNT_CATEGORIES[next].includes(category)) setCategory(ACCOUNT_CATEGORIES[next][0]);
  }

  async function handleSave() {
    const numBalance = Number(balance.replace(/[^0-9]/g, ""));
    if (!name.trim() || balance === "") return;
    setSaving(true);
    try {
      const payload = { name: name.trim(), kind, category, balance: numBalance, memo, updatedAt: Date.now() };
      if (editing?.id != null) {
        await updateAccount(editing.id, payload);
      } else {
        await addAccount(payload);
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
      await deleteAccount(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} title={editing ? "계좌 수정" : "계좌 추가"}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleKindChange("asset")}
            className={`rounded-lg border py-2 text-sm font-medium transition ${
              kind === "asset" ? "border-[var(--income)] bg-[var(--income-bg)] text-[var(--income)]" : "border-[var(--border)] text-[var(--text-secondary)]"
            }`}
          >
            자산
          </button>
          <button
            type="button"
            onClick={() => handleKindChange("liability")}
            className={`rounded-lg border py-2 text-sm font-medium transition ${
              kind === "liability" ? "border-[var(--expense)] bg-[var(--expense-bg)] text-[var(--expense)]" : "border-[var(--border)] text-[var(--text-secondary)]"
            }`}
          >
            부채
          </button>
        </div>

        <Field label="이름">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 청약통장, 전세자금대출" className="input" />
        </Field>

        <Field label="분류">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>

        <Field label="현재 잔액">
          <AmountInput value={balance} onChange={setBalance} />
        </Field>

        <Field label="메모">
          <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (선택)" className="input" />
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
            disabled={saving || !name.trim() || balance === ""}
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
