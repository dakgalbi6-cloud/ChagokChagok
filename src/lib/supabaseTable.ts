import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";

// Replaces dexie-react-hooks' useLiveQuery: no Supabase Realtime (per product decision —
// other tabs/devices only need fresh data on reload), but writes on the *same* tab must
// still show up immediately, matching the old UX. Every mutation calls notify(table) after
// it succeeds; every useTable(table, ...) reader refetches when that fires.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Build = (query: any) => any;

const listeners = new Map<string, Set<() => void>>();

export function notify(table: string) {
  listeners.get(table)?.forEach((cb) => cb());
}

function subscribe(table: string, cb: () => void) {
  let set = listeners.get(table);
  if (!set) {
    set = new Set();
    listeners.set(table, set);
  }
  set.add(cb);
  return () => set!.delete(cb);
}

export async function fetchTable<Row>(table: string, build?: Build): Promise<Row[]> {
  let query = supabase.from(table).select("*");
  if (build) query = build(query);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Row[];
}

export function useTable<Row>(table: string, build?: Build, deps: unknown[] = []): Row[] | undefined {
  const [data, setData] = useState<Row[] | undefined>(undefined);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    let cancelled = false;
    // deps changed (e.g. navigating months) means the *previous* rows belong to a different
    // query scope — filtering them against the new scope's bounds elsewhere (like the
    // calendar's month-range check) would silently produce wrong numbers, not just stale
    // ones. Clear immediately so callers see "loading" instead of mismatched old data.
    // notify()-triggered reloads (same deps, e.g. after adding a row) call load() directly
    // without going through this branch, so they keep showing current data until it's replaced.
    setData(undefined);
    function load() {
      fetchTable<Row>(table, buildRef.current)
        .then((rows) => {
          if (!cancelled) setData(rows);
        })
        .catch((err) => console.error(`Failed to load "${table}"`, err));
    }
    load();
    const unsubscribe = subscribe(table, load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, ...deps]);

  return data;
}
