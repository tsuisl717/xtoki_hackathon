"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useBlockNumber } from "wagmi";
import { getLatestOkbPrice } from "./pyth";

export type LivePrice = {
  price: number | null; // OKB/USD（Pyth Hermes，同 oracle 餵入合約嘅同源）
  dir: "up" | "down" | "flat";
  blockNumber: number;
  /** Hermes 連續取價失敗 / 報價過舊 → banner 顯示維護中 */
  pythDown: boolean;
};

const Ctx = createContext<LivePrice>({ price: null, dir: "flat", blockNumber: 0, pythDown: false });

const FAIL_THRESHOLD = 3;
const STALE_SECS = 60;
const nowSec = () => Math.floor(Date.now() / 1000);

/**
 * 全站共享：由 Pyth Hermes 讀即時 OKB/USD + 當前 block。
 * 同 settler 餵入 OkbPriceOracle 嘅係同一個 Pyth feed，所以 LIVE 同 battle 起始/結算價同源一致。
 */
export function PriceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ price: number | null; dir: "up" | "down" | "flat"; pythDown: boolean }>({
    price: null,
    dir: "flat",
    pythDown: false,
  });
  const prev = useRef(0);
  const failures = useRef(0);
  const lastPub = useRef(0);
  const { data: blockNumber } = useBlockNumber({ query: { refetchInterval: 4000 } });

  useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        const { usd, publishTime } = await getLatestOkbPrice();
        if (!active) return;
        failures.current = 0;
        lastPub.current = publishTime;
        const down = nowSec() - publishTime > STALE_SECS;
        setState({ price: usd, dir: usd > prev.current ? "up" : usd < prev.current ? "down" : "flat", pythDown: down });
        prev.current = usd;
      } catch {
        if (!active) return;
        failures.current += 1;
        const stale = lastPub.current > 0 && nowSec() - lastPub.current > STALE_SECS;
        setState((s) => ({ ...s, dir: "flat", pythDown: failures.current >= FAIL_THRESHOLD || stale }));
      }
    };
    tick();
    const t = setInterval(tick, 3000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  return <Ctx.Provider value={{ ...state, blockNumber: blockNumber ? Number(blockNumber) : 0 }}>{children}</Ctx.Provider>;
}

export function usePrice() {
  return useContext(Ctx);
}

/** 根據即時價同起始價判斷邊個方向領先："UP" / "DOWN" / "tie" / null */
export function leaderOf(livePrice: number | null, startUsd: number): "UP" | "DOWN" | "tie" | null {
  if (livePrice == null || startUsd <= 0) return null;
  if (livePrice > startUsd) return "UP";
  if (livePrice < startUsd) return "DOWN";
  return "tie";
}
