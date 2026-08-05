import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import type { Account } from "../types";
import { formatKRW } from "../lib/format";
import AccountModal from "../components/AccountModal";

export default function AssetsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | undefined>(undefined);

  const accounts = useLiveQuery(() => db.accounts.toArray(), []);

  const assets = (accounts ?? []).filter((a) => a.kind === "asset");
  const liabilities = (accounts ?? []).filter((a) => a.kind === "liability");
  const totalAssets = assets.reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = liabilities.reduce((s, a) => s + a.balance, 0);
  const netWorth = totalAssets - totalLiabilities;

  const shareRatio = useMemo(() => {
    const sum = totalAssets + totalLiabilities;
    if (sum === 0) return 50;
    return Math.round((totalAssets / sum) * 100);
  }, [totalAssets, totalLiabilities]);

  function openAdd() {
    setEditing(undefined);
    setModalOpen(true);
  }
  function openEdit(a: Account) {
    setEditing(a);
    setModalOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-6 text-center">
        <div className="text-xs font-medium text-[var(--text-muted)]">순자산 (자산 - 부채)</div>
        <div className="mt-1 text-3xl font-bold" style={{ color: netWorth >= 0 ? "var(--income)" : "var(--critical)" }}>
          {formatKRW(netWorth)}
        </div>
        <div className="mx-auto mt-4 flex h-2 max-w-sm overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div style={{ width: `${shareRatio}%`, background: "var(--income)" }} />
          <div style={{ width: `${100 - shareRatio}%`, background: "var(--expense)" }} />
        </div>
        <div className="mx-auto mt-2 flex max-w-sm justify-between text-xs">
          <span style={{ color: "var(--income)" }}>자산 {formatKRW(totalAssets)}</span>
          <span style={{ color: "var(--expense)" }}>부채 {formatKRW(totalLiabilities)}</span>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={openAdd}
          className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
        >
          + 계좌 추가
        </button>
      </div>

      <AccountGroup title="자산" accounts={assets} onEdit={openEdit} color="var(--income)" />
      <AccountGroup title="부채" accounts={liabilities} onEdit={openEdit} color="var(--expense)" />

      {modalOpen && <AccountModal editing={editing} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function AccountGroup({
  title,
  accounts,
  onEdit,
  color,
}: {
  title: string;
  accounts: Account[];
  onEdit: (a: Account) => void;
  color: string;
}) {
  const total = accounts.reduce((s, a) => s + a.balance, 0);
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="text-sm font-semibold" style={{ color }}>
          {formatKRW(total)}
        </span>
      </div>
      {accounts.length === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-muted)]">등록된 계좌가 없어요</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border)]">
          {accounts.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onEdit(a)} className="flex w-full items-center justify-between gap-2 py-2.5 text-left">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{a.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">{a.category}</div>
                </div>
                <span className="shrink-0 text-sm font-semibold" style={{ color }}>
                  {formatKRW(a.balance)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
