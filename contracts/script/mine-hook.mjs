#!/usr/bin/env node
// 離線挖 TokiFeeHook 嘅 CREATE2 salt（用 viem keccak256，無 EVM 記憶體限制）。
// 用法：node script/mine-hook.mjs
// 輸出：頭幾個有效 salt + 對應 address；揀一個鏈上未有 code 嘅，hardcode 入 DeployV4。

import { readFileSync } from "node:fs";
import { createPublicClient, encodeAbiParameters, http, keccak256 } from "../../frontend/node_modules/viem/_esm/index.js";

const CREATE2_DEPLOYER = "0x4e59b44847b379578588920cA78FbF26c0B4956C";
const POOL_MANAGER = "0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32";
const TREASURY = "0xe014E767Dc6011b199E393C7f8B297d578e270C4";
const RPC = "https://rpc.xlayer.tech";

// Hooks.AFTER_SWAP_FLAG (1<<6) | AFTER_SWAP_RETURNS_DELTA_FLAG (1<<2) = 64+4 = 68
const FLAGS = (1 << 6) | (1 << 2);
const FLAG_MASK = (1 << 14) - 1; // 0x3fff

const artifact = JSON.parse(readFileSync("./out/TokiFeeHook.sol/TokiFeeHook.json", "utf8"));
const creationCode = artifact.bytecode.object;
const constructorArgs = encodeAbiParameters(
  [{ type: "address" }, { type: "address" }],
  [POOL_MANAGER, TREASURY],
);
const initcode = creationCode + constructorArgs.slice(2);
const initcodeHash = keccak256(initcode);

console.log("initcode hash:", initcodeHash);

const candidates = [];
const MAX = 200_000;
for (let salt = 0; salt < MAX; salt++) {
  // CREATE2 address = last 20 bytes of keccak256(0xff || deployer || salt || initcodeHash)
  const saltHex = salt.toString(16).padStart(64, "0");
  const packed = "0xff" + CREATE2_DEPLOYER.slice(2) + saltHex + initcodeHash.slice(2);
  const hash = keccak256(packed);
  const addr = "0x" + hash.slice(-40);
  const low14 = parseInt(hash.slice(-4), 16) & FLAG_MASK;
  if (low14 === FLAGS) {
    candidates.push({ salt, addr });
    if (candidates.length >= 10) break;
  }
}

console.log(`found ${candidates.length} flag-matching candidates in 0..${MAX - 1}`);

// 用 viem 檢查每個 candidate 鏈上有冇 code
const client = createPublicClient({ transport: http(RPC) });
for (const c of candidates) {
  const code = await client.getCode({ address: c.addr });
  const free = !code || code === "0x";
  console.log(`  salt=${c.salt.toString().padStart(6)}  addr=${c.addr}  ${free ? "✅ FREE" : "⚠ taken"}`);
}

const firstFree = [];
for (const c of candidates) {
  const code = await client.getCode({ address: c.addr });
  if (!code || code === "0x") {
    firstFree.push(c);
    if (firstFree.length >= 1) break;
  }
}
if (firstFree.length) {
  const f = firstFree[0];
  console.log("\nUse:");
  console.log(`  salt = ${f.salt}`);
  console.log(`  addr = ${f.addr}`);
}
