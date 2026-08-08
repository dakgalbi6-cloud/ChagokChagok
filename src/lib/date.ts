import dayjs, { type Dayjs } from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek";
import weekOfYear from "dayjs/plugin/weekOfYear";
import "dayjs/locale/ko";

dayjs.extend(isoWeek);
dayjs.extend(weekOfYear);
dayjs.locale("ko");

export { dayjs };
export type { Dayjs };

export const todayStr = () => dayjs().format("YYYY-MM-DD");

/** Build a 6-row (42-cell) month grid starting on Sunday, including leading/trailing days. */
export function buildMonthGrid(monthDate: Dayjs): { date: Dayjs; inMonth: boolean }[] {
  const startOfMonth = monthDate.startOf("month");
  const gridStart = startOfMonth.startOf("week"); // dayjs week starts Sunday by default
  const cells: { date: Dayjs; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = gridStart.add(i, "day");
    cells.push({ date: d, inMonth: d.month() === monthDate.month() });
  }
  return cells;
}

export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

export function monthKey(d: Dayjs): string {
  return d.format("YYYY-MM");
}

export function lastDayOfMonth(monthKeyStr: string): number {
  return dayjs(monthKeyStr + "-01").endOf("month").date();
}

export function clampDayInMonth(monthKeyStr: string, day: number): number {
  return Math.min(day, lastDayOfMonth(monthKeyStr));
}

/** The real "YYYY-MM-DD" of a month's last day — unlike a hardcoded "-31", valid as an
 * inclusive upper bound for any month (28/29/30/31 days) when sent to a real date column. */
export function monthEndDate(monthKeyStr: string): string {
  return `${monthKeyStr}-${String(lastDayOfMonth(monthKeyStr)).padStart(2, "0")}`;
}
