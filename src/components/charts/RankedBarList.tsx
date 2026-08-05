import { formatKRW } from "../../lib/format";

export interface RankedItem {
  label: string;
  value: number;
}

export default function RankedBarList({ items, color }: { items: RankedItem[]; color: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-[var(--text-muted)]">데이터가 없어요</p>;
  }
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
            <span className="text-[var(--text-secondary)]">{formatKRW(item.value)}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div
              className="h-full rounded-full"
              style={{ width: `${(item.value / max) * 100}%`, background: color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
