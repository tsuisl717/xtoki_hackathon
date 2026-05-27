# xToki settler bot

獨立 bot：X Layer 鏈上冇 Pyth，所以呢個 bot 充當「**餵價 + 自動開獎**」。每隔 `SETTLER_POLL_MS`：

1. 攞 **Pyth Hermes** OKB/USD 真價 → `OkbPriceOracle.setPrice()`（battle 起始 / 結算讀呢個）；
2. 掃 xToki，見到 active battle 夠 block（`block.number >= expiryBlock`）就 `settle()`。

settler 戶口 = oracle `updater`（least-privilege，只可 `setPrice`），要有少少 X Layer OKB 做 gas。可部署上 Railway 等平台 24/7 無人值守。

## 本地跑

```bash
cd bot
npm install
cp .env.example .env   # 填下面環境變數
node settler.mjs
```

環境變數（`bot/.env` 或 Railway Variables）：

| Var | 說明 |
| --- | --- |
| `SETTLER_PRIVATE_KEY` | settler 私鑰（= oracle updater，有少少 OKB 做 gas）★ |
| `XTOKI_GAME_ADDRESS` | xToki game 合約地址 ★ |
| `OKB_ORACLE` | OkbPriceOracle 合約地址 ★ |
| `RPC_URL` | X Layer RPC（mainnet `https://rpc.xlayer.tech`）|
| `CHAIN_ID` | `196`（mainnet）/ `1952`（testnet）— 簽名 chainId 要同 RPC 對返 |
| `SETTLER_POLL_MS` | poll 間隔（預設 8000；`MAX_PRICE_AGE=300s` 內疏啲都得）|

> service URL（Railway 俾嘅 domain）開出嚟係個健康狀態 JSON（settler 地址 / 最新價 / 已結算場數）。

## 部署上 Railway（推薦，24/7）

1. repo push 上 GitHub。
2. Railway → **New Project → Deploy from GitHub repo** → 揀 repo。
3. **Settings → Root Directory** 設 `bot`（只裝 bot 依賴）。
4. 自動偵測 Node：`npm install` + `npm start`。
5. **Variables** 加上面啲環境變數。
6. Deploy → Logs 應該見餵價 log（`OKB $… 已餵 oracle | block … | N 場`）。

## 重要

- settler 戶口要有 X Layer OKB（每筆 setPrice / settle 喺 X Layer 約 ~0.000002 OKB；poll 越密用越多）。
- **唔好同時喺本地同 Railway 用同一個 settler key 跑兩個** → 撞 nonce。
- 用**專用、低額、唔係 deployer/treasury** 嘅 key 做 settler。Railway Variables 加密儲存，唔好 commit 入 git。
- oracle `updater` immutable：要換 settler key 就要連 oracle + game 一齊重部署（game.oracle 都係 immutable）。
