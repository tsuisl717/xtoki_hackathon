# xToki ⚡

**鏈上 OKB/USD 預測對戰 + sqrt bonding-curve 籌碼 token，行真‧canonical Uniswap v4，部署喺 X Layer（OKX 鏈，gas 用 OKB）。**

用 native OKB 沿 **sqrt bonding curve** mint 籌碼 **xToki**；攞住 xToki 去玩 **100-block OKB/USD UP/DOWN 一對一對戰**，贏家全取、冇和局。二級買賣行**官方 Uniswap v4 池**（native OKB / xToki），每筆 swap 經 **TokiFeeHook** 抽 0.3% 入金庫。X Layer 鏈上冇 Pyth，所以價格由一個 **settler bot** 餵 Pyth Hermes OKB/USD 入 push oracle。

> ⚠️ Hackathon / 測試階段。主網部署用 token 名 **xTest（XTEST）**。未經審計，唔好擺大額真錢。

---

## 🟢 Live on X Layer mainnet（chain 196）

行**官方 canonical Uniswap v4 PoolManager** + native OKB 池。

| 合約 | 地址 |
| --- | --- |
| Toki（xTest 籌碼 token） | `0x8b21Abd0a6E170d632f867882A6dE9bC12C5299e` |
| xToki（對戰 game） | `0xF4c1029E876bc17F68645eFE7BC37a792a342102` |
| OkbPriceOracle（push oracle） | `0x3aDa8D4851D8c7357f4985D68485171960aE8923` |
| TokiFeeHook（v4 swap fee → 金庫） | `0xF397766f5aBc8E0a240a81721619A5A2bb5Bc044` |
| PoolManager（canonical，全鏈共用） | `0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32` |
| Swap router（PoolSwapTest） | `0x40637ea6be18E73aF478BAF1EE06fcd4Cb30AC25` |
| LP router（PoolModifyLiquidityTest） | `0xff9b4C990cA99624F955d8250De8cBD1f8611340` |

池 PoolKey：`currency0 = address(0)`（native OKB）、`currency1 = xToki`、fee 3000、tickSpacing 60、hooks = TokiFeeHook。Explorer：[OKLink X Layer](https://www.oklink.com/x-layer)。

---

## 🎮 遊戲規則（xToki）

1. **開盤**：玩家 A 押注 xToki + 揀方向 — **UP（升）** 或 **DOWN（跌）**（可加房間標題 / 描述）。
2. **接單**：玩家 B 自動接相反邊、押同額。接單一刻：
   - 由 oracle 鎖低當前 OKB/USD 做**起始價**；
   - 即時抽 **0.3% 手續費**：雙方各自推薦人各抽自己半注嘅 `referralBps`（預設 **20%**，即最多 0.06%），餘額**即時 burn**（通縮）；
   - 開始計 **100 個 block（~3 分鐘，X Layer ~2s/block）**。
3. **結算**：100 block 後**任何人**可 `settle()`，讀 oracle 當前 OKB/USD：
   - 收市價 **高過** 起始價 → **UP 贏**；**低過** → **DOWN 贏**；
   - **啱啱相等 → 冇和局**：倒數延長 `TIEBREAK_BLOCKS`（10 block），下一個讀數定生死。
4. **領獎**：贏家 `claim()` 全取彩池（已扣開盤嗰 0.3%）。Pull-over-push 派彩。

救命掣：`cancelBattle()`（Open 冇人接可取消退款）、`voidBattle()`（過咗 `voidGrace` 仍未結算 → 雙方各退 `prizePool/2`）。手續費硬上限 5%。

---

## 🪙 xToki 籌碼 token（Toki.sol）

- **Mint**：俾 native OKB → 抽 **0.3% → 金庫（treasury）** → 餘下 net 入 **reserve**（POL backing），按 **sqrt bonding curve** mint xToki 俾你。
  - 曲線：`spot p(s) = sqrt(s)/SCALE_R`，累積 `reserve R(s) = (2/3)·s^1.5/SCALE_R`；前期升得快（concave）= 早期金庫累積快。
  - 硬上限 `MAX_SUPPLY = 21,000,000`。mint 用二分搜尋（只用 sqrt，無 cube root）。
- **Burn**：只有綁定嘅 game 可以 burn（對戰開盤嗰 0.3% 通縮）。
- **Reserve**：treasury 用 `withdrawReserveForPOL(to, amount)` 提去加 LP / 穩價。
- `setGame` 一次性、只准 treasury（防 front-run）。`spotPrice()` / `floorPrice()` view。

## 💱 二級市場（真 Uniswap v4）

- xToki / native-OKB 池掛 **TokiFeeHook**（OZ uniswap-hooks `BaseHookFee`）：每筆 swap 抽 **0.3% → 金庫**。連 LP 嘅 0.3% fee（owner 係 LP），賣出實收約 0.6% spread。
- 前端 mint widget 有 **Mint / Sell** 切換：Sell = 經 swap router 賣 xToki → OKB（要 approve router）。

## 🔮 價格 oracle + bot

X Layer 鏈上冇 Pyth 合約 → 用 **push 模式**：
- **OkbPriceOracle.sol**：`updater`（settler）唯一可 `setPrice`；`priceNoOlderThan(MAX_PRICE_AGE=300s)` 防 stale。`updater` immutable。
- **bot/settler.mjs**：每隔 `SETTLER_POLL_MS` 攞 **Pyth Hermes** OKB/USD 真價餵 oracle + 掃 battle 自動 `settle()`。chain 由 `CHAIN_ID` env 決定（196 mainnet / 1952 testnet）。

---

## 🏗️ Monorepo 結構

```
xToki/
├── contracts/                  # Foundry 智能合約（Solidity 0.8.26, via_ir, cancun）
│   ├── src/
│   │   ├── Toki.sol                # sqrt bonding-curve 籌碼 token（native OKB mint）
│   │   ├── xToki.sol           # 對戰 game：開盤/接單/結算/領取 + 推薦 + 通縮
│   │   ├── OkbPriceOracle.sol      # push oracle（settler 餵 Pyth Hermes OKB/USD）
│   │   ├── TokiFeeHook.sol         # v4 hook：swap 抽 0.3% → 金庫
│   │   ├── interfaces/
│   ├── test/                       # Toki.t.sol(10) · xToki.t.sol(6)
│   ├── script/                     # DeployV4 / AddLiquidityV4 / RemoveLiquidityV4 / SwapV4 …
│   └── foundry.toml
├── frontend/                   # Next.js 14 + wagmi v2 + RainbowKit v2（OKX wallet 行頭）
│   ├── app/                        # 大廳 / 開盤 / battle / 排行榜 / 推薦 / 領獎 / whitepaper / admin
│   ├── components/                 # MintCard, BondingCurveChart, Navbar, BattleCard …
│   └── lib/                        # wagmi config, ABI, Pyth Hermes client, i18n(zh/en), hooks
└── bot/                        # settler.mjs：餵價 + 自動開獎（Railway 24/7）
```

## 🧱 技術棧

| 層 | 技術 |
| --- | --- |
| 合約 | Solidity 0.8.26 · Foundry（via_ir, cancun）· OpenZeppelin v5 · OZ uniswap-hooks · Uniswap v4 |
| Oracle | push（OkbPriceOracle）+ Pyth **Hermes** OKB/USD（off-chain，bot 餵） |
| 前端 | Next.js 14 · React 18 · TypeScript · TailwindCSS · i18n（zh/en） |
| Web3 | wagmi v2 · viem v2 · RainbowKit v2（OKX / MetaMask / WalletConnect / Injected）· TanStack Query |
| Bot | Node + viem（餵價 + settle）|

---

## 🚀 快速開始

> 需要：[Node 18+](https://nodejs.org)、[Foundry](https://book.getfoundry.sh/getting-started/installation)。Windows 用 Git Bash / WSL 行 Foundry 最順。

### 1) 合約

`lib/`、`node_modules/` 冇 commit，第一次要裝返（forge install / npm i）然後：

```bash
cd contracts
forge build
# 注意：完整 forge test 會 cold-compile 壞咗嘅 lib submodule。用 sparse（單 contract）：
forge test --match-contract TokiTest -vvv        # 10 passed
forge test --match-contract xTokiTest -vvv   # 6 passed
```

### 2) 部署上 X Layer mainnet（canonical v4）

```bash
cd contracts
cp .env.example .env   # 填 PRIVATE_KEY(deployer/treasury)、SETTLER(oracle updater 地址)、可選 TREASURY/FEE_BPS/MIN_WAGER
forge script script/DeployV4.s.sol:DeployV4 --rpc-url https://rpc.xlayer.tech --broadcast
```

`DeployV4` 會：部署 Toki + OkbPriceOracle + TokiFeeHook（CREATE2 挖址）→ seed mint → 初始化 native-OKB 池 → 用 `LiquidityAmounts` 計正確 L 落 LP → 部署 xToki + `setGame`。輸出嘅地址填入前端 / bot env。

> 模擬（唔上鏈）：去走 `--broadcast` 就會 fork mainnet state 行一次。補 / 撤 LP、試 swap 分別有 `AddLiquidityV4` / `RemoveLiquidityV4` / `SwapV4`。

### 3) 前端

```bash
cd frontend
npm install
cp .env.example .env.local
# 填：
#   NEXT_PUBLIC_CHAIN_ID=196
#   NEXT_PUBLIC_RPC_URL=https://rpc.xlayer.tech
#   NEXT_PUBLIC_GAME_ADDRESS / NEXT_PUBLIC_TOKEN_ADDRESS / NEXT_PUBLIC_OKB_ORACLE
#   NEXT_PUBLIC_SWAP_ROUTER / NEXT_PUBLIC_HOOK_ADDRESS        ← v4 二級池（賣出用）
#   NEXT_PUBLIC_WC_PROJECT_ID=<cloud.reown.com 攞，OKX 手機/WalletConnect 先需要>
npm run dev   # http://localhost:3000
```

> OKX **桌面擴充**唔使 projectId 就連到（injected）；OKX **手機 / 掃 QR** 要真實 `NEXT_PUBLIC_WC_PROJECT_ID`。

### 4) Settler bot（餵價 + 自動開獎）

```bash
cd bot
npm install
cp .env.example .env   # SETTLER_PRIVATE_KEY(= oracle updater) / XTOKI_GAME_ADDRESS / OKB_ORACLE / RPC_URL / CHAIN_ID=196 / SETTLER_POLL_MS
node settler.mjs
```

部署上 Railway（Root Directory 設 `bot`）即可 24/7。詳見 [bot/README.md](bot/README.md)。

---

## 🧠 設計取捨

- **Push oracle 而唔係 on-chain Pyth**：X Layer 鏈上冇 Pyth，所以 settler bot 餵 Hermes 真價。半信任（updater 餵價）。`MAX_PRICE_AGE` 防 stale；`priceNoOlderThan` 過舊就 revert，join/settle 唔會用到爛價。
- **開盤即收費 + burn**：手續費喺 `joinBattle` 一次過收，當場 burn（通縮）+ 派推薦人，唔使等 claim，節奏快。
- **冇和局**：價啱啱相等就延長 block，下一個讀數定生死 → 一定有贏家。
- **真 Uniswap v4 + native OKB**：行官方 canonical PoolManager，OKB 做 currency0（address(0)）；TokiFeeHook 用 ERC-6909 claims 慳 gas 收 fee。
- **Bonding curve sqrt（concave）**：前期單價貴 → 早期為金庫 / reserve 募集更多資金；mint 二分搜尋只需 sqrt。

## 🔐 安全

- `Ownable`（game）/ treasury-gated（token reserve）/ updater-gated（oracle）權限分離。手續費硬上限 5%。
- **角色 key 最小權限**：settler（oracle updater）係獨立低權限 key，只可 `setPrice`，洩漏最多餵錯價；**唔好**將 deployer / treasury key 擺落 bot / Railway。
- oracle `updater` 同 game `oracle` 都 **immutable** → 換 settler = 重部署成套。
- treasury 可提 reserve / 係唯一 LP（rug 風險集中喺 owner，由部署者自律）。
- ⚠️ 未經正式審計，請勿擺大額真實資金。

## 🛠️ 疑難排解（本機 TLS）

企業網絡 / 防毒攔 TLS 會令 `npm install` 報 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`、`foundryup`/`curl` 報 `CRYPT_E_NO_REVOCATION_CHECK`：

```bash
npm config set strict-ssl false
echo "ssl-no-revoke" > ~/.curlrc
# Node fetch（bot 餵 Hermes）：NODE_TLS_REJECT_UNAUTHORIZED=0（settler.mjs 已設，本機 demo 用）
```

> 正式做法係將公司 root CA 加入 `NODE_EXTRA_CA_CERTS`，唔好長期關 strict-ssl。

---

*唔係投資建議。玩得開心 ⚡*
