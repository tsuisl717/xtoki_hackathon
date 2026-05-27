import { BattleStatus } from "./constants";

export type Battle = {
  id: number;
  playerA: `0x${string}`;
  playerB: `0x${string}`;
  wager: bigint;
  aIsUp: boolean; // 開盤者 A 揀 UP(true) 定 DOWN(false)
  startPrice: bigint; // B 接單一刻 OKB/USD (1e8)；未接單為 0
  createdAt: number;
  startAt: number;
  startBlock: number; // B 接單嘅 block
  expiryBlock: number; // startBlock + BATTLE_DURATION_BLOCKS
  winner: `0x${string}`;
  status: BattleStatus;
  settlePrice: bigint; // 結算 OKB/USD (1e8)；未結算為 0
  title: string;
  description: string;
};

export type PlayerStats = {
  wins: bigint;
  losses: bigint;
  ties: bigint;
  battlesPlayed: bigint;
  totalWagered: bigint;
  totalWon: bigint;
};

/** 將合約 getBattle 回傳嘅 struct（已 decode 成 object）轉成前端 Battle */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseBattle(id: number, raw: any): Battle {
  return {
    id,
    playerA: raw.playerA,
    playerB: raw.playerB,
    wager: raw.wager,
    aIsUp: raw.aIsUp,
    startPrice: raw.startPrice,
    createdAt: Number(raw.createdAt),
    startAt: Number(raw.startAt),
    startBlock: Number(raw.startBlock),
    expiryBlock: Number(raw.expiryBlock),
    winner: raw.winner,
    status: Number(raw.status) as BattleStatus,
    settlePrice: raw.settlePrice,
    title: raw.title ?? "",
    description: raw.description ?? "",
  };
}
