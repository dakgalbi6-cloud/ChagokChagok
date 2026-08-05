import { useMemo, useState } from "react";
import { formatKRW, formatKRWShort } from "../../lib/format";

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const BAR_MAX = 22;
const BAR_GAP = 2;
// Headroom above the bars for the hover tooltip — overflow-x:auto implies overflow-y:auto, which clips it otherwise.
const TOOLTIP_RESERVE = 84;

export default function BarTrendChart({
  labels,
  tooltipLabels,
  series,
  height = 220,
}: {
  labels: string[];
  /** Full, unambiguous label per bucket (e.g. "2026년 8월 15일") shown in the hover tooltip instead of the short axis label. */
  tooltipLabels?: string[];
  series: TrendSeries[];
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;

  const max = useMemo(() => {
    let m = 0;
    for (const s of series) for (const v of s.values) m = Math.max(m, v);
    return m;
  }, [series]);

  const hasData = max > 0;
  const niceMax = useMemo(() => niceCeil(max || 1), [max]);
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => niceMax * f);

  const chartH = height - 24; // leave room for x labels
  const rowMaxW = series.length * BAR_MAX + (series.length - 1) * BAR_GAP;
  const minGroupW = 36;
  const minLabelStep = n > 20 ? Math.ceil(n / 12) : n > 12 ? 2 : 1;

  if (!hasData) {
    return (
      <div className="flex items-center justify-center text-sm text-[var(--text-muted)]" style={{ height }}>
        데이터가 없어요
      </div>
    );
  }

  return (
    <div>
      {series.length >= 2 && (
        <div className="mb-2 flex gap-4">
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </div>
          ))}
        </div>
      )}
      <div className="flex">
        <div
          className="flex shrink-0 flex-col justify-between pr-2 text-right"
          style={{ height: chartH, marginTop: TOOLTIP_RESERVE }}
        >
          {ticks.map((t, i) => (
            <span key={i} className="text-[10px] leading-none text-[var(--text-muted)]">
              {t === 0 ? "0" : formatKRWShort(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto" style={{ paddingTop: TOOLTIP_RESERVE }}>
          <div style={{ minWidth: n > 20 ? `${n * 28}px` : undefined }}>
            <div className="relative" style={{ height: chartH }}>
              {ticks.map((t, i) => (
                <div
                  key={i}
                  className="absolute left-0 right-0 h-px"
                  style={{ bottom: `${(t / niceMax) * 100}%`, background: "var(--border)" }}
                />
              ))}
              <div className="absolute inset-0 flex items-end">
                {labels.map((_, i) => (
                  <div
                    key={i}
                    className="relative flex h-full flex-1 items-end justify-center"
                    style={{ minWidth: minGroupW }}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover((h) => (h === i ? null : h))}
                    onClick={() => setHover((h) => (h === i ? null : i))}
                  >
                    <div className="flex h-full items-end justify-center" style={{ gap: BAR_GAP, width: rowMaxW }}>
                      {series.map((s) => {
                        const v = s.values[i] ?? 0;
                        const pct = (v / niceMax) * 100;
                        return (
                          <div
                            key={s.key}
                            style={{
                              flex: 1,
                              maxWidth: BAR_MAX,
                              height: `${pct}%`,
                              background: s.color,
                              borderRadius: "3px 3px 0 0",
                              minHeight: v > 0 ? 2 : 0,
                            }}
                          />
                        );
                      })}
                    </div>
                    {hover === i && (
                      <div
                        className="absolute bottom-full z-10 mb-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs shadow-lg"
                        style={
                          i < n * 0.25
                            ? { left: 0 }
                            : i > n * 0.75
                              ? { right: 0 }
                              : { left: "50%", transform: "translateX(-50%)" }
                        }
                      >
                        <div className="mb-1 font-semibold text-[var(--text-primary)]">{tooltipLabels?.[i] ?? labels[i]}</div>
                        {series.map((s) => (
                          <div key={s.key} className="flex items-center justify-between gap-3" style={{ color: s.color }}>
                            <span className="flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
                              {s.label}
                            </span>
                            <span className="font-semibold">{formatKRW(s.values[i] ?? 0)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-1 flex">
              {labels.map((l, i) => (
                <div key={i} className="flex-1 text-center text-[10px] text-[var(--text-muted)]" style={{ minWidth: minGroupW }}>
                  {i % minLabelStep === 0 ? l : ""}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function niceCeil(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.floor(Math.log10(v));
  const base = Math.pow(10, exp);
  const frac = v / base;
  let niceFrac;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 5) niceFrac = 5;
  else niceFrac = 10;
  return niceFrac * base;
}
