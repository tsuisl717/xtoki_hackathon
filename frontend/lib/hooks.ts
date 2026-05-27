"use client";

import { useEffect, useMemo, useState } from "react";
import { parseAbiItem } from "viem";
import { useAccount, usePublicClient, useReadContract, useReadContracts } from "wagmi";
import {
  erc20Abi,
  TOKEN_ADDRESS,
  GAME_ADDRESS,
  XTOKI_DEPLOY_BLOCK,
  xTokiAbi,
} from "./contracts";
import { Battle, parseBattle, PlayerStats } from "./types";

const REFERRER_SET_EVENT = parseAbiItem(
  "event ReferrerSet(address indexed player, address indexed referrer)",
);

/** 每秒 tick 嘅 now（秒），畀 countdown 用 */
export function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** 讀合約 owner */
export function useXTokiOwner() {
  return useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "owner",
  });
}

/** 連住嘅錢包係咪 owner */
export function useIsOwner(): boolean {
  const { address } = useAccount();
  const { data: owner } = useXTokiOwner();
  return !!address && !!owner && address.toLowerCase() === (owner as string).toLowerCase();
}

/** 讀 nextBattleId */
export function useNextBattleId() {
  return useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "nextBattleId",
    query: { refetchInterval: 5000 },
  });
}

/** 讀合約最低押注（wei）*/
export function useMinWager() {
  return useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "minWager",
    query: { refetchInterval: 30000 },
  });
}

/** 一次過讀晒所有 battles（demo 規模用 multicall；正式環境建議改用 subgraph / events index）*/
export function useAllBattles(): { battles: Battle[]; isLoading: boolean; refetch: () => void } {
  const { data: nextId } = useNextBattleId();
  const count = nextId ? Number(nextId) - 1 : 0;

  const contracts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        address: GAME_ADDRESS,
        abi: xTokiAbi,
        functionName: "getBattle" as const,
        args: [BigInt(i + 1)] as const,
      })),
    [count],
  );

  const { data, isLoading, refetch } = useReadContracts({
    contracts,
    query: { enabled: count > 0, refetchInterval: 5000 },
  });

  const battles = useMemo(() => {
    if (!data) return [];
    return data
      .map((r, i) => (r.status === "success" ? parseBattle(i + 1, r.result) : null))
      .filter((b): b is Battle => b !== null)
      .reverse(); // 新嘅排前面
  }, [data]);

  return { battles, isLoading, refetch };
}

/** 讀單一 battle */
export function useBattle(id: number) {
  const { data, isLoading, refetch } = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "getBattle",
    args: [BigInt(id)],
    query: { enabled: id > 0, refetchInterval: 4000 },
  });
  const battle = data ? parseBattle(id, data) : undefined;
  return { battle, isLoading, refetch };
}

/** 讀可提取金額 */
export function useClaimable(address?: `0x${string}`) {
  return useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "claimable",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });
}

/** 玩家綁定咗嘅推薦人（零地址 = 未綁定）*/
export function useReferrer(address?: `0x${string}`) {
  return useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "referrerOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 8000 },
  });
}

/** 推薦統計：推薦人數、累積佣金、全域佣金比例（bps）*/
export function useReferralInfo(address?: `0x${string}`): {
  count: number;
  earned: bigint;
  bps: number;
  refetch: () => void;
} {
  const countQ = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "referralCount",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 8000 },
  });
  const earnedQ = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "referralEarned",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 8000 },
  });
  const bpsQ = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "referralBps",
    query: { refetchInterval: 30000 },
  });

  return {
    count: Number(countQ.data ?? 0),
    earned: (earnedQ.data as bigint | undefined) ?? 0n,
    bps: Number(bpsQ.data ?? 0),
    refetch: () => {
      countQ.refetch();
      earnedQ.refetch();
    },
  };
}

/** 由 ReferrerSet 事件讀返你推薦過嘅玩家地址（off-chain log 查詢，每 12s 刷新）*/
export function useReferees(referrer?: `0x${string}`): {
  referees: `0x${string}`[];
  isLoading: boolean;
} {
  const client = usePublicClient();
  const [referees, setReferees] = useState<`0x${string}`[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!client || !referrer) {
      setReferees([]);
      return;
    }
    let active = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const logs = await client.getLogs({
          address: GAME_ADDRESS,
          event: REFERRER_SET_EVENT,
          args: { referrer },
          fromBlock: XTOKI_DEPLOY_BLOCK,
          toBlock: "latest",
        });
        if (active) setReferees(logs.map((l) => l.args.player as `0x${string}`));
      } catch {
        if (active) setReferees([]);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    load();
    const t = setInterval(load, 12000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [client, referrer]);

  return { referees, isLoading };
}

/** xToki 餘額 + 對 xToki game 嘅 allowance（判斷使唔使 approve）*/
export function useXTokiToken(needed: bigint) {
  const { address } = useAccount();
  const balanceQ = useReadContract({
    address: TOKEN_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });
  const allowanceQ = useReadContract({
    address: TOKEN_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, GAME_ADDRESS] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });

  const balance = (balanceQ.data as bigint | undefined) ?? 0n;
  const allowance = (allowanceQ.data as bigint | undefined) ?? 0n;

  return {
    balance,
    allowance,
    needsApproval: allowance < needed,
    enoughBalance: balance >= needed,
    refetch: () => {
      balanceQ.refetch();
      allowanceQ.refetch();
    },
  };
}

export type LeaderboardRow = { address: `0x${string}`; stats: PlayerStats };

/** 讀 leaderboard（頭 limit 個玩家 + 統計）*/
export function useLeaderboard(limit = 100): { rows: LeaderboardRow[]; isLoading: boolean } {
  const { data, isLoading } = useReadContract({
    address: GAME_ADDRESS,
    abi: xTokiAbi,
    functionName: "getLeaderboard",
    args: [0n, BigInt(limit)],
    query: { refetchInterval: 8000 },
  });

  const rows = useMemo<LeaderboardRow[]>(() => {
    if (!data) return [];
    const [addrs, stats] = data as unknown as [`0x${string}`[], PlayerStats[]];
    return addrs.map((address, i) => ({ address, stats: stats[i] }));
  }, [data]);

  return { rows, isLoading };
}
