import { Outlet } from "react-router-dom";
import { useTransactionModal } from "../context/TransactionModalContext";
import ReorderableNav from "./ReorderableNav";

const NAV_ITEMS = [
  { to: "/", label: "캘린더", end: true },
  { to: "/dashboard", label: "대시보드" },
  { to: "/flow", label: "자금흐름" },
  { to: "/fixed", label: "고정 지출/월별 수입" },
  { to: "/category", label: "카테고리" },
];

export default function Layout() {
  const { openAdd } = useTransactionModal();

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-5xl flex-col px-4 pb-16 sm:px-6">
      <header className="sticky top-0 z-30 -mx-4 mb-4 border-b border-[var(--border)] bg-[var(--page)]/90 px-4 pt-5 pb-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              ARIN 가계부
            </span>
          </div>
          <button
            type="button"
            onClick={() => openAdd()}
            className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            추가하기
          </button>
        </div>
        <ReorderableNav items={NAV_ITEMS} />
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
