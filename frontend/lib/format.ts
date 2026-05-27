import { formatUnits, parseUnits } from "viem";
import { PRICE_DECIMALS, XTOKI_DECIMALS } from "./constants";

/** xToki（18 位）→ 易讀字串 */
export function fmtXToki(amount: bigint, maxFrac = 2): string {
  const n = Number(formatUnits(amount, XTOKI_DECIMALS));
  return n.toLocaleString("en-US", { maximumFractionDigits: maxFrac });
}

export function parseXToki(input: string): bigint {
  return parseUnits(input || "0", XTOKI_DECIMALS);
}

/** strike/settle 鏈上 int (1e8) → USD float */
export function priceToUsd(price: bigint): number {
  return Number(formatUnits(price < 0n ? -price : price, PRICE_DECIMALS)) * (price < 0n ? -1 : 1);
}

/** USD 字串（"3000.5"）→ 鏈上 int64 (1e8) */
export function usdToPrice(input: string): bigint {
  return parseUnits(input || "0", PRICE_DECIMALS);
}

export function fmtUsd(n: number, frac?: number): string {
  // 自適應小數：大數 2 位，~$1 用 4 位（xToki 1 分鐘嘅微細變動先睇到），細過 $1 用 6 位
  const f = frac ?? (Math.abs(n) >= 1000 ? 2 : Math.abs(n) >= 1 ? 4 : 6);
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: f,
    maximumFractionDigits: f,
  });
}

export function shortAddr(addr?: string): string {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/** 地址頭 6 個字（0x + 4），用喺對戰標題 0x1234 vs 0x5678 */
export function headAddr(addr?: string): string {
  if (!addr) return "—";
  return addr.slice(0, 6);
}

/** 地址頭 6 + … + 尾 3，例如 0x64fe…c3a */
export function headTailAddr(addr?: string): string {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-3)}`;
}

/** 秒數 → mm:ss */
export function fmtDuration(totalSec: number): string {
  if (totalSec <= 0) return "00:00";
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function winRate(wins: number, losses: number, ties: number): string {
  const total = wins + losses + ties;
  if (total === 0) return "—";
  return `${Math.round((wins / total) * 100)}%`;
}
