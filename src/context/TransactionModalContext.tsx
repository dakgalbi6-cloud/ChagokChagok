import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { Transaction } from "../types";
import { todayStr } from "../lib/date";
import TransactionModal from "../components/TransactionModal";

interface ModalState {
  open: boolean;
  defaultDate: string;
  editing?: Transaction;
}

interface Ctx {
  openAdd: (defaultDate?: string) => void;
  openEdit: (tx: Transaction) => void;
}

const TransactionModalCtx = createContext<Ctx | null>(null);

export function TransactionModalProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ModalState>({ open: false, defaultDate: todayStr() });

  const openAdd = useCallback((defaultDate?: string) => {
    setState({ open: true, defaultDate: defaultDate ?? todayStr(), editing: undefined });
  }, []);

  const openEdit = useCallback((tx: Transaction) => {
    setState({ open: true, defaultDate: tx.date, editing: tx });
  }, []);

  const close = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
  }, []);

  const value = useMemo(() => ({ openAdd, openEdit }), [openAdd, openEdit]);

  return (
    <TransactionModalCtx.Provider value={value}>
      {children}
      {state.open && (
        <TransactionModal
          defaultDate={state.defaultDate}
          editing={state.editing}
          onClose={close}
        />
      )}
    </TransactionModalCtx.Provider>
  );
}

export function useTransactionModal() {
  const ctx = useContext(TransactionModalCtx);
  if (!ctx) throw new Error("useTransactionModal must be used within TransactionModalProvider");
  return ctx;
}
