import type { Dayjs } from "./date";

export type FlowMode = "day" | "week" | "month" | "year";

const D = (d: Dayjs) => d.format("YYYY-MM-DD");

export function getFlowRange(mode: FlowMode, anchor: Dayjs): { start: string; end: string; label: string } {
  if (mode === "day") {
    return { start: D(anchor), end: D(anchor), label: anchor.format("YYYY년 M월 D일 (ddd)") };
  }
  if (mode === "week") {
    const start = anchor.startOf("week");
    const end = anchor.endOf("week");
    return { start: D(start), end: D(end), label: `${start.format("YYYY.M.D")} ~ ${end.format("M.D")}` };
  }
  if (mode === "month") {
    return { start: D(anchor.startOf("month")), end: D(anchor.endOf("month")), label: anchor.format("YYYY년 M월") };
  }
  return { start: D(anchor.startOf("year")), end: D(anchor.endOf("year")), label: anchor.format("YYYY년") };
}

export function shiftFlowAnchor(mode: FlowMode, anchor: Dayjs, dir: 1 | -1): Dayjs {
  if (mode === "day") return anchor.add(dir, "day");
  if (mode === "week") return anchor.add(dir, "week");
  if (mode === "month") return anchor.add(dir, "month");
  return anchor.add(dir, "year");
}
