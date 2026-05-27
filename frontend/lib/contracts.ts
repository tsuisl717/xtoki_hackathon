import { xTokiAbi } from "./abi";

export { xTokiAbi };

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

/** 對戰 / game 合約 */
export const GAME_ADDRESS = (process.env.NEXT_PUBLIC_GAME_ADDRESS ?? ZERO_ADDRESS) as `0x${string}`;
/** xToki token 合約 */
export const TOKEN_ADDRESS = (process.env.NEXT_PUBLIC_TOKEN_ADDRESS ?? ZERO_ADDRESS) as `0x${string}`;

/** v4 swap router（PoolSwapTest）— 二級賣出 xToki→OKB 行佢 */
export const SWAP_ROUTER_ADDRESS = (process.env.NEXT_PUBLIC_SWAP_ROUTER ?? ZERO_ADDRESS) as `0x${string}`;
/** TokiFeeHook（PoolKey 一部分；每筆 swap 抽 0.3% → 金庫）*/
export const HOOK_ADDRESS = (process.env.NEXT_PUBLIC_HOOK_ADDRESS ?? ZERO_ADDRESS) as `0x${string}`;
/** 池參數（DeployV4：native OKB(currency0) / xToki(currency1), 0.3% fee, tickSpacing 60）*/
export const POOL_FEE = 3000;
export const POOL_TICK_SPACING = 60;
/** v4 TickMath 邊界 sqrtPriceX96（賣出 oneForZero 用 MAX-1 做 price limit）*/
export const MIN_SQRT_PRICE = 4295128739n;
export const MAX_SQRT_PRICE = 1461446703485210103287273052203988822378723970342n;

/** xToki game 部署 block：畀 event log 查詢做 fromBlock，唔使掃成條鏈。重部署後更新此值（或設 env）。*/
export const XTOKI_DEPLOY_BLOCK = BigInt(
  process.env.NEXT_PUBLIC_XTOKI_DEPLOY_BLOCK ?? "10896427",
);

export const TARGET_CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 1952);

/** 主網模式：env `NEXT_PUBLIC_IS_MAINNET=true|1`（或 chain id = 1）→ 隱藏 faucet / 金庫等 testnet-only 入口 */
export const IS_MAINNET =
  process.env.NEXT_PUBLIC_IS_MAINNET === "true" ||
  process.env.NEXT_PUBLIC_IS_MAINNET === "1" ||
  TARGET_CHAIN_ID === 1;

/** 區塊瀏覽器 base（按 chain）。本地鏈冇瀏覽器 → 空。*/
const EXPLORERS: Record<number, string> = {
  1: "https://etherscan.io",
  11155111: "https://sepolia.etherscan.io",
  196: "https://www.oklink.com/x-layer",
  195: "https://www.oklink.com/x-layer-testnet",
  1952: "https://www.oklink.com/x-layer-testnet",
};
export const EXPLORER_BASE = EXPLORERS[TARGET_CHAIN_ID] ?? "";

/** 地址 → Etherscan 連結（冇瀏覽器嘅鏈回 null）*/
export function explorerAddress(addr?: string): string | null {
  return EXPLORER_BASE && addr ? `${EXPLORER_BASE}/address/${addr}` : null;
}

/** Toki token：用 native OKB mint（payable）+ bonding curve 價格 view */
export const tokiAbi = [
  {
    type: "function",
    name: "mint",
    stateMutability: "payable",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "spotPrice",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "floorPrice",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalSupply",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "reserve",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "treasury",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "withdrawReserveForPOL",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
] as const;

/** v4 swap router（PoolSwapTest.swap）— 賣出 xToki→OKB。
 *  注意：settle 喺 router context 行 transferFrom(user→PoolManager)，所以用家要 approve 呢個 router（唔係 PoolManager）。*/
export const swapRouterAbi = [
  {
    type: "function",
    name: "swap",
    stateMutability: "payable",
    inputs: [
      {
        name: "key",
        type: "tuple",
        components: [
          { name: "currency0", type: "address" },
          { name: "currency1", type: "address" },
          { name: "fee", type: "uint24" },
          { name: "tickSpacing", type: "int24" },
          { name: "hooks", type: "address" },
        ],
      },
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "zeroForOne", type: "bool" },
          { name: "amountSpecified", type: "int256" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
      {
        name: "testSettings",
        type: "tuple",
        components: [
          { name: "takeClaims", type: "bool" },
          { name: "settleUsingBurn", type: "bool" },
        ],
      },
      { name: "hookData", type: "bytes" },
    ],
    outputs: [{ name: "delta", type: "int256" }],
  },
] as const;

/** game / token 地址都填咗（唔係零地址）先當設定完成 */
export const IS_CONFIGURED =
  GAME_ADDRESS.toLowerCase() !== ZERO_ADDRESS && TOKEN_ADDRESS.toLowerCase() !== ZERO_ADDRESS;

/** 最細 ERC-20 介面 + faucet */
export const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "mint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
] as const;
