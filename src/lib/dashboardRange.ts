import { dayjs, monthKey, type Dayjs } from "./date";

export type PeriodType = "day" | "week" | "month" | "year";

export interface Bucket {
  key: string;
  label: string;
  start: string; // YYYY-MM-DD inclusive
  end: string; // YYYY-MM-DD inclusive
}

export interface RangeResult {
  navLabel: string;
  buckets: Bucket[];
  rangeStart: string;
  rangeEnd: string;
}

const D = (d: Dayjs) => d.format("YYYY-MM-DD");

export function getRange(periodType: PeriodType, anchor: Dayjs): RangeResult {
  if (periodType === "day") {
    const start = anchor.startOf("month");
    const end = anchor.endOf("month");
    const buckets: Bucket[] = [];
    const days = end.date();
    for (let d = 1; d <= days; d++) {
      const day = start.date(d);
      buckets.push({ key: D(day), label: String(d), start: D(day), end: D(day) });
    }
    return { navLabel: anchor.format("YYYY년 M월"), buckets, rangeStart: D(start), rangeEnd: D(end) };
  }

  if (periodType === "week") {
    // Weeks-of-month ("1주차, 2주차, ...") anchored to calendar week rows (Sun–Sat),
    // clipped to the month so a leading/trailing partial week still counts as its own 주차.
    const startOfMonth = anchor.startOf("month");
    const endOfMonth = anchor.endOf("month");
    const buckets: Bucket[] = [];
    let weekStart = startOfMonth.startOf("week");
    let i = 1;
    while (weekStart.isBefore(endOfMonth) || weekStart.isSame(endOfMonth, "day")) {
      const weekEnd = weekStart.endOf("week");
      const clippedStart = weekStart.isBefore(startOfMonth) ? startOfMonth : weekStart;
      const clippedEnd = weekEnd.isAfter(endOfMonth) ? endOfMonth : weekEnd;
      buckets.push({ key: `${monthKey(anchor)}-w${i}`, label: `${i}주차`, start: D(clippedStart), end: D(clippedEnd) });
      weekStart = weekStart.add(1, "week");
      i++;
    }
    return { navLabel: anchor.format("YYYY년 M월"), buckets, rangeStart: D(startOfMonth), rangeEnd: D(endOfMonth) };
  }

  if (periodType === "month") {
    const start = anchor.startOf("year");
    const buckets: Bucket[] = [];
    for (let i = 0; i < 12; i++) {
      const m = start.add(i, "month");
      buckets.push({ key: m.format("YYYY-MM"), label: `${i + 1}월`, start: D(m.startOf("month")), end: D(m.endOf("month")) });
    }
    return { navLabel: anchor.format("YYYY년"), buckets, rangeStart: D(start), rangeEnd: D(start.endOf("year")) };
  }

  // year
  const endYear = anchor.year();
  const startYear = endYear - 5;
  const buckets: Bucket[] = [];
  for (let y = startYear; y <= endYear; y++) {
    const yStart = dayjs(`${y}-01-01`);
    buckets.push({ key: String(y), label: `${y}`, start: D(yStart), end: D(yStart.endOf("year")) });
  }
  return {
    navLabel: `${startYear} - ${endYear}`,
    buckets,
    rangeStart: buckets[0].start,
    rangeEnd: buckets[buckets.length - 1].end,
  };
}

export function shiftAnchor(periodType: PeriodType, anchor: Dayjs, dir: 1 | -1): Dayjs {
  if (periodType === "day" || periodType === "week") return anchor.add(dir, "month");
  if (periodType === "month") return anchor.add(dir, "year");
  return anchor.add(dir * 6, "year");
}

export interface SinglePeriod {
  start: string; // YYYY-MM-DD inclusive
  end: string; // YYYY-MM-DD inclusive
  label: string;
}

// A different shape than getRange()/shiftAnchor() on purpose: those build a set of trend-chart
// buckets across a wider window (e.g. "month" mode spans the whole year, one bucket per month).
// This is for browsing exactly one day/week/month/year at a time, à la CalendarPage's day/week/
// month scope — prev/next moves by that same unit, not by the wider window.
export function singlePeriod(periodType: PeriodType, anchor: Dayjs): SinglePeriod {
  if (periodType === "day") return { start: D(anchor), end: D(anchor), label: anchor.format("YYYY년 M월 D일 (ddd)") };
  if (periodType === "week") {
    const start = anchor.startOf("week");
    const end = anchor.endOf("week");
    return { start: D(start), end: D(end), label: `${start.format("YYYY년 M/D")} ~ ${end.format("M/D")}` };
  }
  if (periodType === "month") {
    return { start: D(anchor.startOf("month")), end: D(anchor.endOf("month")), label: anchor.format("YYYY년 M월") };
  }
  return { start: D(anchor.startOf("year")), end: D(anchor.endOf("year")), label: anchor.format("YYYY년") };
}

export function shiftSinglePeriod(periodType: PeriodType, anchor: Dayjs, dir: 1 | -1): Dayjs {
  return anchor.add(dir, periodType);
}

// Full, unambiguous label for a bucket — used in chart tooltips where space isn't tight.
export function bucketTooltipLabel(periodType: PeriodType, bucket: Bucket): string {
  const start = dayjs(bucket.start);
  if (periodType === "day") return start.format("YYYY년 M월 D일 (ddd)");
  if (periodType === "week") {
    const end = dayjs(bucket.end);
    return `${bucket.label} (${start.format("M/D")}~${end.format("M/D")})`;
  }
  if (periodType === "month") return start.format("YYYY년 M월");
  return `${bucket.label}년`;
}
