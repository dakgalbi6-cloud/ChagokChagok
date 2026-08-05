export function formatKRW(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}${Math.abs(Math.round(amount)).toLocaleString("ko-KR")}원`;
}

export function formatKRWShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_0000_0000) {
    const v = abs / 1_0000_0000;
    return `${sign}${Number.isInteger(v) ? v : v.toFixed(1)}억`;
  }
  if (abs >= 1_0000) {
    const v = abs / 1_0000;
    return `${sign}${Number.isInteger(v) ? v : v.toFixed(1)}만`;
  }
  return `${sign}${abs.toLocaleString("ko-KR")}`;
}
