// xToki 自動結算 bot（settle-only，輕量）
// ----------------------------------------------------------------------------
// 同舊 keeper 唔同：唔會持續餵價。只係每隔幾秒掃一次，見到 battle 夠 block
// （block.number >= expiryBlock）就帶 Pyth 報價自動 settle。gas 跟場數，極少。
//
// 跑法（喺 frontend/ 目錄）：
//   .env.local 要有： SETTLER_PRIVATE_KEY（獨立戶口，有少少 OKB 做 gas）
//                     NEXT_PUBLIC_GAME_ADDRESS、NEXT_PUBLIC_RPC_URL
//   npm run settler
//
// 可選： SETTLER_POLL_MS（預設 8000）、SETTLER_DRY_RUN=1、SETTLER_INSECURE_TLS=1（本機 TLS 攔截）
// ----------------------------------------------------------------------------

import { readFileSync, existsSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, defineChain } from "viem";
import { privateKeyToAccount } from "viem/accounts";

function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  }
}
loadEnv(".env.local");
loadEnv(".env");
if (process.env.SETTLER_INSECURE_TLS === "1") process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const RPC = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.xlayer.tech";
const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 196);
// X Layer 鏈（OKB 做 gas）；196 = mainnet、1952 = testnet。
const xLayer = defineChain({
  id: CHAIN_ID,
  name: CHAIN_ID === 196 ? "X Layer" : "X Layer Testnet",
  nativeCurrency: {name: "OKB", symbol: "OKB", decimals: 18},
  rpcUrls: {default: {http: [RPC]}},
});
const BLITZ = process.env.NEXT_PUBLIC_GAME_ADDRESS;
const HERMES = process.env.NEXT_PUBLIC_HERMES_URL || "https://hermes.pyth.network";
const PRICE_ID =
  process.env.NEXT_PUBLIC_OKB_USD_PRICE_ID ||
  "0xd6f83dfeaff95d596ddec26af2ee32f391c206a183b161b7980821860eeef2f5";
const POLL_MS = Number(process.env.SETTLER_POLL_MS || 8000);
const DRY_RUN = process.env.SETTLER_DRY_RUN === "1";

let PK = process.env.SETTLER_PRIVATE_KEY || "";
if (PK && !PK.startsWith("0x")) PK = "0x" + PK;

if (!BLITZ || BLITZ.startsWith("0x0000")) {
  console.error("❌ NEXT_PUBLIC_GAME_ADDRESS 未設定。");
  process.exit(1);
}
if (!DRY_RUN && !/^0x[0-9a-fA-F]{64}$/.test(PK)) {
  console.error("❌ SETTLER_PRIVATE_KEY 未設定或格式錯（要 0x + 64 hex）。或用 SETTLER_DRY_RUN=1 試行。");
  process.exit(1);
}

const blitzAbi = parseAbi([
  "function nextBattleId() view returns (uint256)",
  "function pyth() view returns (address)",
  "function settle(uint256 id, bytes[] priceUpdate) payable",
  "function getBattle(uint256) view returns ((address playerA, address playerB, uint128 wager, bool aIsUp, int256 startPrice, uint64 createdAt, uint64 startAt, uint64 startBlock, uint64 expiryBlock, address winner, uint8 status, int256 settlePrice, string title, string description))",
]);
const pythAbi = parseAbi(["function getUpdateFee(bytes[] updateData) view returns (uint256)"]);

const STATUS_ACTIVE = 2;
const account = DRY_RUN ? undefined : privateKeyToAccount(PK);
const publicClient = createPublicClient({ chain: xLayer, transport: http(RPC) });
const walletClient = DRY_RUN ? undefined : createWalletClient({ account, chain: xLayer, transport: http(RPC) });

let pythAddr;

async function fetchPythUpdate() {
  const res = await fetch(`${HERMES}/v2/updates/price/latest?ids[]=${PRICE_ID}&encoding=hex`);
  if (!res.ok) throw new Error(`Hermes ${res.status}`);
  const json = await res.json();
  return json.binary.data.map((d) => (d.startsWith("0x") ? d : `0x${d}`));
}

async function settleBattle(id) {
  const updateData = await fetchPythUpdate();
  const fee = await publicClient.readContract({
    address: pythAddr,
    abi: pythAbi,
    functionName: "getUpdateFee",
    args: [updateData],
  });
  if (DRY_RUN) {
    console.log(`   [dry-run] 會 settle #${id}（fee ${fee} wei）`);
    return;
  }
  const hash = await walletClient.writeContract({
    address: BLITZ,
    abi: blitzAbi,
    functionName: "settle",
    args: [BigInt(id), updateData],
    value: fee,
  });
  const rcpt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(`   ✅ 自動開獎 #${id}（block ${rcpt.blockNumber}, ${hash.slice(0, 10)}…）`);
}

async function tick() {
  try {
    if (!pythAddr) {
      pythAddr = await publicClient.readContract({ address: BLITZ, abi: blitzAbi, functionName: "pyth" });
    }
    const nextId = await publicClient.readContract({ address: BLITZ, abi: blitzAbi, functionName: "nextBattleId" });
    const count = Number(nextId) - 1;
    const blockNum = await publicClient.getBlockNumber();
    let pending = 0;

    for (let id = 1; id <= count; id++) {
      const b = await publicClient.readContract({ address: BLITZ, abi: blitzAbi, functionName: "getBattle", args: [BigInt(id)] });
      if (Number(b.status) === STATUS_ACTIVE && blockNum >= b.expiryBlock) {
        pending++;
        console.log(`🔔 #${id} 夠 block（${blockNum} ≥ ${b.expiryBlock}），自動開獎中…`);
        try {
          await settleBattle(id);
        } catch (e) {
          console.error(`   ⚠️  #${id} 結算失敗：${e.shortMessage || e.message}`);
        }
      }
    }
    if (pending === 0) console.log(`[${new Date().toLocaleTimeString()}] block ${blockNum}，掃 ${count} 場，冇到期。`);
  } catch (e) {
    console.error("tick error:", e.shortMessage || e.message);
  }
}

console.log("⚡ xToki 自動開獎 bot 啟動（settle-only）");
console.log(`   xToki : ${BLITZ}`);
console.log(`   模式      : ${DRY_RUN ? "DRY-RUN" : `settler ${account.address}`}`);
console.log(`   輪詢      : 每 ${POLL_MS / 1000}s（只係到期先發 tx，唔餵價）\n`);

await tick();
setInterval(tick, POLL_MS);
