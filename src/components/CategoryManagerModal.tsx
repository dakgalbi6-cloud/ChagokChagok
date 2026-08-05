import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import db from "../db";
import type { TxType } from "../types";
import Modal from "./Modal";

export default function CategoryManagerModal({ type, onClose }: { type: TxType; onClose: () => void }) {
  const categories = useLiveQuery(() => db.categories.where("type").equals(type).sortBy("order"), [type]);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");

  const list = categories ?? [];

  async function handleAdd() {
    const name = newName.trim();
    if (!name) return;
    if (list.some((c) => c.name === name)) {
      setError("이미 있는 카테고리예요");
      return;
    }
    setError("");
    const maxOrder = list.reduce((m, c) => Math.max(m, c.order), -1);
    await db.categories.add({ type, name, order: maxOrder + 1 });
    setNewName("");
  }

  async function handleDelete(id?: number) {
    if (id == null || list.length <= 1) return;
    await db.categories.delete(id);
  }

  async function handleMove(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const a = list[index];
    const b = list[target];
    if (a.id == null || b.id == null) return;
    await db.transaction("rw", db.categories, async () => {
      await db.categories.update(a.id!, { order: b.order });
      await db.categories.update(b.id!, { order: a.order });
    });
  }

  return (
    <Modal onClose={onClose} title={type === "expense" ? "지출 카테고리 관리" : "수입 카테고리 관리"}>
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            placeholder="새 카테고리 이름"
            className="input"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!newName.trim()}
            className="shrink-0 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            추가
          </button>
        </div>
        {error && <p className="-mt-2 text-xs text-[var(--critical)]">{error}</p>}

        <ul className="flex max-h-80 flex-col divide-y divide-[var(--border)] overflow-y-auto">
          {list.map((c, i) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2">
              <span className="truncate text-sm">{c.name}</span>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => handleMove(i, -1)}
                  disabled={i === 0}
                  aria-label="위로"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-30"
                >
                  <ArrowIcon dir="up" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(i, 1)}
                  disabled={i === list.length - 1}
                  aria-label="아래로"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-30"
                >
                  <ArrowIcon dir="down" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  disabled={list.length <= 1}
                  aria-label="삭제"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--critical)] disabled:opacity-30"
                >
                  <TrashIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white"
        >
          완료
        </button>
      </div>
    </Modal>
  );
}

function ArrowIcon({ dir }: { dir: "up" | "down" }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path
        d={dir === "up" ? "M4 10l4-4 4 4" : "M4 6l4 4 4-4"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path
        d="M3 4.5h10M6.5 4.5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1.5M4.5 4.5l.6 8.4a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
