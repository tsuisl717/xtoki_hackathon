// ── 遊戲常數（同合約對齊）──

export const XTOKI_DECIMALS = 18;
/** startPrice / settlePrice 嘅鏈上精度：1e8 = $1 */
export const PRICE_DECIMALS = 8;

/** 固定對戰時長：100 個 block（~3 分鐘，X Layer ~2s/block）*/
export const BATTLE_DURATION_BLOCKS = 100;
/** 約略每個 block 秒數（X Layer ~2s）*/
export const SECONDS_PER_BLOCK = 2;

// 合約 Status enum
export enum BattleStatus {
  None = 0,
  Open = 1,
  Active = 2,
  Settled = 3,
  Cancelled = 4,
  Voided = 5,
}

export const STATUS_META: Record<BattleStatus, { label: string; color: string }> = {
  [BattleStatus.None]: { label: "—", color: "text-gray-500" },
  [BattleStatus.Open]: { label: "等緊接單", color: "text-xtoki-accent" },
  [BattleStatus.Active]: { label: "對戰中", color: "text-xtoki-accent2" },
  [BattleStatus.Settled]: { label: "已結算", color: "text-gray-400" },
  [BattleStatus.Cancelled]: { label: "已取消", color: "text-gray-500" },
  [BattleStatus.Voided]: { label: "已作廢退款", color: "text-gray-500" },
};

/** i18n key for each status（label 經 t() 取，color 仍用 STATUS_META）*/
export const STATUS_KEY: Record<BattleStatus, string> = {
  [BattleStatus.None]: "status.none",
  [BattleStatus.Open]: "status.open",
  [BattleStatus.Active]: "status.active",
  [BattleStatus.Settled]: "status.settled",
  [BattleStatus.Cancelled]: "status.cancelled",
  [BattleStatus.Voided]: "status.voided",
};

export const FEED_LABEL = "OKB/USDT";
