import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import {
  injectedWallet,
  metaMaskWallet,
  okxWallet,
  walletConnectWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { defineChain } from "viem";
import { http } from "wagmi";

const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 1952);
const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? "https://testrpc.xlayer.tech";
const isMainnet = chainId === 196; // X Layer mainnet = 196；testnet = 1952

/**
 * X Layer 鏈（OKB 做 gas），由 env 決定 testnet(1952) 定 mainnet(196)。
 * 改 NEXT_PUBLIC_CHAIN_ID + NEXT_PUBLIC_RPC_URL 就切換；連錯網時 <NetworkGuard> 彈 banner。
 * （viem 內置 xLayerTestnet 係舊 chain 195，同 testrpc 實報嘅 1952 唔同，所以自己 defineChain。）
 */
export const xLayerChain = defineChain({
  id: chainId,
  name: isMainnet ? "X Layer" : "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
  blockExplorers: {
    default: {
      name: "OKLink",
      url: isMainnet ? "https://www.oklink.com/x-layer" : "https://www.oklink.com/x-layer-testnet",
    },
  },
  testnet: !isMainnet,
});

export const config = getDefaultConfig({
  appName: "xToki ⚡",
  projectId: process.env.NEXT_PUBLIC_WC_PROJECT_ID ?? "xtoki_dev",
  chains: [xLayerChain],
  // X Layer 係 OKX 嘅鏈 → OKX Wallet 排第一（必有）。傳咗 wallets 就完全用呢個 list（唔再用預設）。
  wallets: [
    {
      groupName: "Recommended",
      wallets: [okxWallet, metaMaskWallet, walletConnectWallet, injectedWallet],
    },
  ],
  transports: {
    [xLayerChain.id]: http(rpcUrl),
  },
  ssr: true,
});

export const SUPPORTED_CHAIN = xLayerChain;
