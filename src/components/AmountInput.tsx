export default function AmountInput({
  value,
  onChange,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="input flex items-center gap-1">
      <input
        type="text"
        inputMode="numeric"
        value={value ? Number(value.replace(/[^0-9]/g, "")).toLocaleString("ko-KR") : ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        autoFocus={autoFocus}
        className="min-w-0 flex-1 border-none bg-transparent p-0 text-right text-base text-[var(--text-primary)] outline-none"
      />
      <span className="shrink-0 text-sm text-[var(--text-muted)]">원</span>
    </div>
  );
}
