// xToki bot —— 餵 Pyth OKB/USD 入 OkbPriceOracle ＋ 自動開獎（settle）
// ----------------------------------------------------------------------------
// 每隔幾秒：① 攞 Pyth Hermes OKB/USD 真價 → oracle.setPrice（battle 起始/結算讀呢個）
//          ② 掃 battle，夠 block（block.number >= expiryBlock）就 settle。
// X Layer 鏈上冇 Pyth，所以呢個 bot 充當「Pyth 餵價 + 開獎」。settler 戶口 = oracle updater。
//
// 環境變數（bot/.env）：
//   SETTLER_PRIVATE_KEY   bot 戶口私鑰（= oracle updater，有少少 X Layer OKB 做 gas）  ★必填
//   XTOKI_GAME_ADDRESS     xToki game 合約                                            ★必填
//   OKB_ORACLE            OkbPriceOracle 合約                                         ★必填
//   RPC_URL               X Layer testnet RPC（預設 testrpc.xlayer.tech）
//   SETTLER_POLL_MS       預設 8000
// ----------------------------------------------------------------------------
import "dotenv/config";
import http from "node:http";
import { createPublicClient, createWalletClient, defineChain, http as viemHttp, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";

// 呢部開發機 TLS 攔截，Node HTTPS（viem/undici）會 "HTTP request failed"；testnet demo skip TLS verify。
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const env = (k, alt) => process.env[k] ?? process.env[alt];
const RPC = env("RPC_URL", "NEXT_PUBLIC_RPC_URL") || "https://testrpc.xlayer.tech";
// chain id 要同 RPC 對返（簽名用 EIP-155 chainId；錯咗 RPC 會 reject）。196 = mainnet、1952 = testnet。
const CHAIN_ID = Number(env("CHAIN_ID", "NEXT_PUBLIC_CHAIN_ID") || 1952);
const xLayer = defineChain({
  id: CHAIN_ID,
  name: CHAIN_ID === 196 ? "X Layer" : "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
});
const BLITZ = env("XTOKI_GAME_ADDRESS", "NEXT_PUBLIC_GAME_ADDRESS");
const ORACLE = env("OKB_ORACLE", "NEXT_PUBLIC_OKB_ORACLE");
const OKB_FEED = "0xd6f83dfeaff95d596ddec26af2ee32f391c206a183b161b7980821860eeef2f5";
const POLL_MS = Number(process.env.SETTLER_POLL_MS || 8000);
const PORT = Number(process.env.PORT || 3000);

let PK = process.env.SETTLER_PRIVATE_KEY || "";
if (PK && !PK.startsWith("0x")) PK = "0x" + PK;

if (!BLITZ || BLITZ.startsWith("0x0000")) {
  console.error("❌ XTOKI_GAME_ADDRESS 未設定");
  process.exit(1);
}
if (!ORACLE || ORACLE.startsWith("0x0000")) {
  console.error("❌ OKB_ORACLE 未設定");
  process.exit(1);
}
if (!/^0x[0-9a-fA-F]{64}$/.test(PK)) {
  console.error("❌ SETTLER_PRIVATE_KEY 未設定或格式錯（要 0x + 64 hex）");
  process.exit(1);
}

const blitzAbi = parseAbi([
  "function nextBattleId() view returns (uint256)",
  "function settle(uint256 id)",
  "function getBattle(uint256) view returns ((address playerA, address playerB, uint128 wager, bool aIsUp, int256 startPrice, uint64 createdAt, uint64 startAt, uint64 startBlock, uint64 expiryBlock, address winner, uint8 status, int256 settlePrice, string title, string description))",
]);
const oracleAbi = parseAbi(["function setPrice(int256 price)"]);

const STATUS_ACTIVE = 2;
const account = privateKeyToAccount(PK);
const publicClient = createPublicClient({ chain: xLayer, transport: viemHttp(RPC) });
const walletClient = createWalletClient({ account, chain: xLayer, transport: viemHttp(RPC) });
const health = { startedAt: new Date().toISOString(), lastTick: null, lastBlock: 0, lastOkb: null, settledTotal: 0, lastError: null };

async function feedOracle() {
  const res = await fetch(`https://hermes.pyth.network/v2/updates/price/latest?ids[]=${OKB_FEED}&parsed=true`);
  if (!res.ok) throw new Error(`Hermes ${res.status}`);
  const j = await res.json();
  const p = j.parsed[0].price;
  const usd = Number(p.price) * 10 ** p.expo;
  const price1e8 = BigInt(Math.round(usd * 1e8)); // oracle 用 1e8 精度（同 Pyth）
  const hash = await walletClient.writeContract({ address: ORACLE, abi: oracleAbi, functionName: "setPrice", args: [price1e8] });
  await publicClient.waitForTransactionReceipt({ hash });
  return usd;
}

async function settleBattle(id) {
  const hash = await walletClient.writeContract({ address: BLITZ, abi: blitzAbi, functionName: "settle", args: [BigInt(id)] });
  const rcpt = await publicClient.waitForTransactionReceipt({ hash });
  health.settledTotal++;
  console.log(`   ✅ 自動開獎 #${id}（block ${rcpt.blockNumber}, ${hash.slice(0, 10)}…）`);
}

async function tick() {
  try {
    // ① 餵 Pyth OKB/USD 入 oracle（battle 起始/結算讀呢個）
    const usd = await feedOracle();
    health.lastOkb = usd;

    // ② 掃 battle 開獎
    const nextId = await publicClient.readContract({ address: BLITZ, abi: blitzAbi, functionName: "nextBattleId" });
    const count = Number(nextId) - 1;
    const blockNum = await publicClient.getBlockNumber();
    health.lastTick = new Date().toISOString();
    health.lastBlock = Number(blockNum);
    health.lastError = null;
    console.log(`OKB $${usd.toFixed(2)} 已餵 oracle | block ${blockNum} | ${count} 場`);

    for (let id = 1; id <= count; id++) {
      const b = await publicClient.readContract({ address: BLITZ, abi: blitzAbi, functionName: "getBattle", args: [BigInt(id)] });
      if (Number(b.status) === STATUS_ACTIVE && blockNum >= b.expiryBlock) {
        console.log(`🔔 #${id} 夠 block（${blockNum} ≥ ${b.expiryBlock}），自動開獎中…`);
        try {
          await settleBattle(id);
        } catch (e) {
          console.error(`   ⚠️  #${id} 結算失敗：${e.shortMessage || e.message}`);
        }
      }
    }
  } catch (e) {
    health.lastError = e.shortMessage || e.message;
    console.error("tick error:", health.lastError);
  }
}

const healthServer = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true, settler: account.address, contract: BLITZ, oracle: ORACLE, ...health }, null, 2));
});
healthServer.on("error", (e) => {
  if (e.code === "EADDRINUSE") console.warn(`⚠️ health port ${PORT} 已被佔用，跳過 health server（bot 照常餵價 / 開獎）`);
  else console.error("health server error:", e.message);
});
healthServer.listen(PORT, () => console.log(`health server on :${PORT}`));

console.log("⚡ xToki bot 啟動（餵 Pyth OKB/USD + 自動開獎）");
console.log(`   game    : ${BLITZ}`);
console.log(`   oracle  : ${ORACLE}`);
console.log(`   settler : ${account.address}`);
console.log(`   輪詢    : 每 ${POLL_MS / 1000}s\n`);

await tick();
setInterval(tick, POLL_MS);
