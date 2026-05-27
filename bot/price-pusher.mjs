// xToki price-pusher keeper —— 用 Pyth Hermes OKB/USD 真價，swap oracle pool 令 tick 跟住真 OKB 價郁。
// ----------------------------------------------------------------------------
// 點解要佢：X Layer 鏈上冇 Pyth，battle 結算讀 v4 pool TWAP（鏈上 + hook）。mock pool 唔似真池有
// 套利者餵價，所以靜止 → 結算 = 起始 = 平手。呢個 keeper 扮演「套利者」：持續攞 Pyth OKB/USD，
// swap pool 推 tick 跟真價 → battle 起始/結算 = 真 OKB 價、自動有升跌。
//
// 環境變數：PRIVATE_KEY（有 mock OKB/USDT + OKB gas 嘅戶口，例如 deployer）★必填
//          RPC_URL（預設 testrpc.xlayer.tech）、PUSHER_POLL_MS（預設 6000）
// 用法（喺 contracts/.env 有 PRIVATE_KEY）：
//   cd bot && PRIVATE_KEY=0x... node price-pusher.mjs
// ----------------------------------------------------------------------------
import "dotenv/config";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";

// 呢部開發機 TLS 攔截，Node HTTPS（viem/undici）會 "HTTP request failed"；testnet demo skip TLS verify。
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const xLayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://testrpc.xlayer.tech"] } },
});

// 新部署地址（chain 1952，OKB≈$94 版）
const POOL_MANAGER = "0xa30D9c775897bb4f86966E022e813070619a9571";
const OKB = "0xB67a59fdDc826df0CC251786ac622ab24ffadAfC"; // currency0（細 address）
const USDT = "0xc45fdCBbBA0B898B2a282DBd9605D9e873021D06"; // currency1
const HOOK = "0x5428f6919A71d92cc3487e9F6bc00d346bD59040";
const SWAP_ROUTER = "0x4663F52AEF247B0707A9BD2e7C92b5a3666F4686";
const GAME = "0x2970f9772000B5bC297C7ad71e8B3bFD29b84206";
const OKB_FEED = "0xd6f83dfeaff95d596ddec26af2ee32f391c206a183b161b7980821860eeef2f5";

const RPC = process.env.RPC_URL || "https://testrpc.xlayer.tech";
const POLL_MS = Number(process.env.PUSHER_POLL_MS || 6000);
let PK = process.env.PRIVATE_KEY || "";
if (PK && !PK.startsWith("0x")) PK = "0x" + PK;
if (!/^0x[0-9a-fA-F]{64}$/.test(PK)) {
  console.error("❌ PRIVATE_KEY 未設定或格式錯（要 0x + 64 hex；用有 mock OKB/USDT 嘅 deployer 戶口）");
  process.exit(1);
}

const hookAbi = parseAbi(["function currentTick(bytes32 id) view returns (int24)"]);
const gameAbi = parseAbi(["function poolId() view returns (bytes32)"]);
const erc20Abi = parseAbi(["function approve(address spender, uint256 amount) returns (bool)"]);
// PoolKey=(currency0,currency1,fee,tickSpacing,hooks)；SwapParams=(zeroForOne,amountSpecified,sqrtPriceLimitX96)
const swapAbi = parseAbi([
  "function swap((address,address,uint24,int24,address) key, (bool,int256,uint160) params, (bool,bool) testSettings, bytes hookData) payable returns (int256)",
]);

const account = privateKeyToAccount(PK);
const publicClient = createPublicClient({ chain: xLayerTestnet, transport: http(RPC) });
const walletClient = createWalletClient({ account, chain: xLayerTestnet, transport: http(RPC) });
const poolKey = [OKB, USDT, 3000, 60, HOOK];

const MIN_SQRT = 4295128739n; // TickMath.MIN_SQRT_PRICE + 1
const MAX_SQRT = 1461446703485210103287273052203988822378723970342n - 1n; // MAX_SQRT_PRICE - 1

/** tick → sqrtPriceX96（近似，做 swap limit 夠用）*/
function tickToSqrtPriceX96(tick) {
  const ratio = Math.pow(1.0001, tick / 2);
  return BigInt(Math.round(ratio * 2 ** 96));
}

async function fetchOkb() {
  const res = await fetch(`https://hermes.pyth.network/v2/updates/price/latest?ids[]=${OKB_FEED}&parsed=true`);
  if (!res.ok) throw new Error(`Hermes ${res.status}`);
  const j = await res.json();
  const p = j.parsed[0].price;
  const usd = Number(p.price) * 10 ** p.expo;
  const tick = Math.round(Math.log(usd) / Math.log(1.0001)); // 精確 tick，令 pool 緊貼 Pyth（唔對齊 60）
  return { usd, tick };
}

let poolId;
async function tick() {
  try {
    const { usd, tick: target } = await fetchOkb();
    const current = await publicClient.readContract({ address: HOOK, abi: hookAbi, functionName: "currentTick", args: [poolId] });
    const diff = target - Number(current);
    if (Math.abs(diff) < 3) {
      console.log(`OKB $${usd.toFixed(2)} | tick ${current} ≈ target ${target}，唔使推`);
      return;
    }
    const zeroForOne = diff < 0; // target < current → OKB 跌 → 賣 OKB(c0→c1)
    const limit = zeroForOne
      ? (tickToSqrtPriceX96(target) > MIN_SQRT ? tickToSqrtPriceX96(target) : MIN_SQRT)
      : (tickToSqrtPriceX96(target) < MAX_SQRT ? tickToSqrtPriceX96(target) : MAX_SQRT);
    const hash = await walletClient.writeContract({
      address: SWAP_ROUTER,
      abi: swapAbi,
      functionName: "swap",
      args: [poolKey, [zeroForOne, -(10n ** 24n), limit], [false, false], "0x"],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log(`OKB $${usd.toFixed(2)} | 推 tick ${current}→${target}（${zeroForOne ? "賣OKB" : "買OKB"}）${hash.slice(0, 10)}…`);
  } catch (e) {
    console.error("pusher error:", e.shortMessage || e.message);
  }
}

console.log("⚡ xToki price-pusher 啟動：Pyth OKB/USD → swap oracle pool 跟真價");
console.log(`   pusher : ${account.address}`);
poolId = await publicClient.readContract({ address: GAME, abi: gameAbi, functionName: "poolId" });
console.log(`   poolId : ${poolId}`);
// 開頭 approve 一次（swap router 拉 token）
for (const t of [OKB, USDT]) {
  const h = await walletClient.writeContract({ address: t, abi: erc20Abi, functionName: "approve", args: [SWAP_ROUTER, 2n ** 255n] });
  await publicClient.waitForTransactionReceipt({ hash: h });
}
console.log(`   已 approve OKB/USDT 俾 swap router，每 ${POLL_MS / 1000}s 跟價\n`);

await tick();
setInterval(tick, POLL_MS);
