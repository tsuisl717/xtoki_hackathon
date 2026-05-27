// Pyth Hermes off-chain 讀 OKB/USD 即時價 —— 純前端 header ticker 顯示用，唔上鏈。
// 結算價係合約讀 Uniswap v4 pool 嘅 TWAP（X Layer 冇 Pyth 合約），同呢度無關。
const OKB_USD_PRICE_ID = "0xd6f83dfeaff95d596ddec26af2ee32f391c206a183b161b7980821860eeef2f5";

// 支援多個 Hermes endpoint（逗號分隔）；主端點 down 就自動 fallback。
const HERMES_URLS = (process.env.NEXT_PUBLIC_HERMES_URL ?? "https://hermes.pyth.network")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const latestPath = (id: string) => `/v2/updates/price/latest?ids[]=${id}&parsed=true&encoding=hex`;

type HermesParsed = {
  id: string;
  price: { price: string; conf: string; expo: number; publish_time: number };
};
type HermesResponse = {
  binary: { encoding: string; data: string[] };
  parsed: HermesParsed[];
};

function toUsd(price: string, expo: number): number {
  return Number(price) * 10 ** expo;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 逐個 Hermes endpoint + 重試攞報價。全部失敗先 throw 一個可讀 error。
 */
async function fetchHermes(path: string, retries: number): Promise<HermesResponse> {
  let lastStatus = 0;
  let lastNet = "";
  for (const base of HERMES_URLS) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(`${base}${path}`, { cache: "no-store" });
        if (res.ok) return (await res.json()) as HermesResponse;
        lastStatus = res.status;
      } catch (e) {
        lastNet = (e as Error)?.message ?? "network error";
      }
      if (attempt < retries) await sleep(300 * (attempt + 1));
    }
  }
  const why = lastStatus ? `HTTP ${lastStatus}` : lastNet || "network error";
  throw new Error(`Pyth price feed unavailable (${why}) — Hermes busy, please retry`);
}

/** 即時 OKB/USD（畀 header ticker 用）。唔重試：快速 fail，由 caller 靜靜吞。*/
export async function getLatestOkbPrice(): Promise<{ usd: number; publishTime: number }> {
  const json = await fetchHermes(latestPath(OKB_USD_PRICE_ID), 0);
  const p = json.parsed[0].price;
  return { usd: toUsd(p.price, p.expo), publishTime: p.publish_time };
}
