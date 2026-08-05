import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink } from "react-router-dom";

export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const ORDER_KEY = "arin.navOrder";
const HIDDEN_KEY = "arin.navHidden";

function loadOrder(defaultOrder: string[]): string[] {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    if (!raw) return defaultOrder;
    const stored: string[] = JSON.parse(raw);
    const kept = stored.filter((to) => defaultOrder.includes(to));
    const missing = defaultOrder.filter((to) => !kept.includes(to));
    return [...kept, ...missing];
  } catch {
    return defaultOrder;
  }
}

function loadHidden(defaultOrder: string[]): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    if (!raw) return [];
    const stored: string[] = JSON.parse(raw);
    return stored.filter((to) => defaultOrder.includes(to));
  } catch {
    return [];
  }
}

export default function ReorderableNav({ items }: { items: NavItem[] }) {
  const defaultOrder = useMemo(() => items.map((i) => i.to), [items]);
  const [order, setOrder] = useState<string[]>(() => loadOrder(defaultOrder));
  const [hidden, setHidden] = useState<string[]>(() => loadHidden(defaultOrder));
  const [editMode, setEditMode] = useState(false);
  const [draggingTo, setDraggingTo] = useState<string | null>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  }, [order]);
  useEffect(() => {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
  }, [hidden]);

  const byTo = useMemo(() => new Map(items.map((i) => [i.to, i])), [items]);
  const orderedItems = order.map((to) => byTo.get(to)).filter((i): i is NavItem => !!i);
  const visibleItems = orderedItems.filter((i) => !hidden.includes(i.to));
  const hiddenItems = orderedItems.filter((i) => hidden.includes(i.to));

  useEffect(() => {
    if (!draggingTo) return;

    function closestTo(x: number, y: number): string | null {
      let best: string | null = null;
      let bestDist = Infinity;
      for (const [to, el] of itemRefs.current) {
        const rect = el.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - x;
        const dy = rect.top + rect.height / 2 - y;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          best = to;
        }
      }
      return best;
    }

    function onMove(e: PointerEvent) {
      const target = closestTo(e.clientX, e.clientY);
      if (!target || target === draggingTo) return;
      setOrder((prev) => {
        const from = prev.indexOf(draggingTo!);
        const to = prev.indexOf(target);
        if (from === -1 || to === -1) return prev;
        const next = [...prev];
        next.splice(from, 1);
        next.splice(to, 0, draggingTo!);
        return next;
      });
    }
    function onUp() {
      setDraggingTo(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draggingTo]);

  function hide(to: string) {
    if (visibleItems.length <= 1) return;
    setHidden((prev) => [...prev, to]);
  }
  function unhide(to: string) {
    setHidden((prev) => prev.filter((h) => h !== to));
  }

  return (
    <div className="mt-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <nav className="flex flex-wrap gap-1">
          {(editMode ? orderedItems : visibleItems).map((item) =>
            editMode ? (
              <div
                key={item.to}
                ref={(el) => {
                  if (el) itemRefs.current.set(item.to, el);
                  else itemRefs.current.delete(item.to);
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingTo(item.to);
                }}
                className={`flex touch-none select-none items-center gap-1 rounded-full border border-dashed py-1.5 pl-3 pr-1.5 text-sm font-medium transition ${
                  draggingTo === item.to
                    ? "border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)] opacity-70"
                    : hidden.includes(item.to)
                      ? "border-[var(--border)] text-[var(--text-muted)] opacity-50"
                      : "border-[var(--border-strong)] text-[var(--text-secondary)]"
                }`}
              >
                <GripIcon />
                {item.label}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => (hidden.includes(item.to) ? unhide(item.to) : hide(item.to))}
                  aria-label={hidden.includes(item.to) ? `${item.label} 다시 표시` : `${item.label} 숨기기`}
                  className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
                >
                  {hidden.includes(item.to) ? <PlusIcon /> : <XIcon />}
                </button>
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-[var(--accent-bg)] text-[var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>
        <button
          type="button"
          onClick={() => setEditMode((v) => !v)}
          aria-label={editMode ? "메뉴 편집 완료" : "메뉴 편집"}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
            editMode ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          {editMode ? <CheckIcon /> : <EditIcon />}
        </button>
      </div>
      {!editMode && hiddenItems.length > 0 && (
        <p className="text-[11px] text-[var(--text-muted)]">
          숨긴 메뉴 {hiddenItems.length}개 — 연필 아이콘을 눌러 다시 표시할 수 있어요.
        </p>
      )}
    </div>
  );
}

function GripIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
      <circle cx="5" cy="3" r="1.3" />
      <circle cx="5" cy="8" r="1.3" />
      <circle cx="5" cy="13" r="1.3" />
      <circle cx="11" cy="3" r="1.3" />
      <circle cx="11" cy="8" r="1.3" />
      <circle cx="11" cy="13" r="1.3" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path
        d="M11.3 2.3a1.4 1.4 0 0 1 2 2L5 12.6l-2.7.7.7-2.7 8.3-8.3Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M3 8.5l3.2 3.2L13 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
