# xToki ⚡

**On-chain OKB/USD prediction battles + a sqrt bonding-curve chip token, running on real canonical Uniswap v4, deployed on X Layer (the OKX chain, gas paid in OKB).**

Mint the **xToki** chip token with native OKB along a **sqrt bonding curve**; take your xToki to play **100-block OKB/USD UP/DOWN one-on-one battles** — winner takes all, no ties. Secondary trading runs on the **official Uniswap v4 pool** (native OKB / xToki), where every swap is charged 0.3% into the treasury via **TokiFeeHook**. There is no Pyth contract on X Layer, so prices are fed by a **settler bot** that pushes Pyth Hermes OKB/USD into a push oracle.

> ⚠️ Hackathon / testing stage. The mainnet deployment uses the token name **xTest (XTEST)**. Unaudited — don't put in large amounts of real money.

---

## 🟢 Live on X Layer mainnet (chain 196)

Runs on the **official canonical Uniswap v4 PoolManager** + a native OKB pool.

| Contract | Address |
| --- | --- |
| Toki (xTest chip token) | `0x8b21Abd0a6E170d632f867882A6dE9bC12C5299e` |
| xToki (battle game) | `0xF4c1029E876bc17F68645eFE7BC37a792a342102` |
| OkbPriceOracle (push oracle) | `0x3aDa8D4851D8c7357f4985D68485171960aE8923` |
| TokiFeeHook (v4 swap fee → treasury) | `0xF397766f5aBc8E0a240a81721619A5A2bb5Bc044` |
| PoolManager (canonical, shared chain-wide) | `0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32` |
| Swap router (PoolSwapTest) | `0x40637ea6be18E73aF478BAF1EE06fcd4Cb30AC25` |
| LP router (PoolModifyLiquidityTest) | `0xff9b4C990cA99624F955d8250De8cBD1f8611340` |

Pool PoolKey: `currency0 = address(0)` (native OKB), `currency1 = xToki`, fee 3000, tickSpacing 60, hooks = TokiFeeHook. Explorer: [OKLink X Layer](https://www.oklink.com/x-layer).

---

## 🎮 Game rules (xToki)

1. **Open**: Player A stakes xToki and picks a direction — **UP** or **DOWN** (an optional room title / description can be added).
2. **Join**: Player B automatically takes the opposite side and stakes the same amount. At the moment of joining:
   - the oracle locks in the current OKB/USD as the **start price**;
   - a **0.3% fee** is taken immediately: each side's referrer earns a `referralBps` cut of that side's half of the fee (default **20%**, i.e. at most 0.06%), and the remainder is **burned on the spot** (deflationary);
   - the **100-block (~3 minutes, X Layer ~2s/block)** countdown begins.
3. **Settle**: after 100 blocks **anyone** can call `settle()`, which reads the current OKB/USD from the oracle:
   - close **above** the start price → **UP wins**; **below** → **DOWN wins**;
   - **exactly equal → no tie**: the countdown is extended by `TIEBREAK_BLOCKS` (10 blocks), and the next reading decides.
4. **Claim**: the winner calls `claim()` to take the whole pot (with the 0.3% taken at open already deducted). Pull-over-push payout.

Safety hatches: `cancelBattle()` (an Open battle with no taker can be cancelled and refunded), `voidBattle()` (if still unsettled past `voidGrace` → each side is refunded `prizePool/2`). Fee hard cap 5%.

---

## 🪙 xToki chip token (Toki.sol)

- **Mint**: send native OKB → **0.3% → treasury** is taken → the remaining net goes into **reserve** (POL backing), and xToki is minted to you along the **sqrt bonding curve**.
  - Curve: `spot p(s) = sqrt(s)/SCALE_R`, cumulative `reserve R(s) = (2/3)·s^1.5/SCALE_R`; rises fast early (concave) = the treasury accumulates fast early.
  - Hard cap `MAX_SUPPLY = 21,000,000`. Mint uses binary search (sqrt only, no cube root).
- **Burn**: only the bound game can burn (the 0.3% deflation taken when a battle opens).
- **Reserve**: the treasury uses `withdrawReserveForPOL(to, amount)` to pull it out for adding LP / price support.
- `setGame` is one-time and treasury-only (anti front-run). `spotPrice()` / `floorPrice()` views.

## 💱 Secondary market (real Uniswap v4)

- The xToki / native-OKB pool carries **TokiFeeHook** (OZ uniswap-hooks `BaseHookFee`): every swap takes **0.3% → treasury**. Together with the LP's own 0.3% fee (the owner is the LP), selling incurs roughly a 0.6% spread.
- The frontend mint widget has a **Mint / Sell** toggle: Sell = sell xToki → OKB via the swap router (requires approving the router).

## 🔮 Price oracle + bot

There is no Pyth contract on X Layer → use **push mode**:
- **OkbPriceOracle.sol**: the `updater` (settler) is the only address that can `setPrice`; `priceNoOlderThan(MAX_PRICE_AGE=300s)` guards against stale prices. `updater` is immutable.
- **bot/settler.mjs**: every `SETTLER_POLL_MS` it fetches the real **Pyth Hermes** OKB/USD price, feeds the oracle, and scans battles to auto-`settle()`. The chain is decided by the `CHAIN_ID` env (196 mainnet / 1952 testnet).

---

## 🏗️ Monorepo structure

```
xToki/
├── contracts/                  # Foundry smart contracts (Solidity 0.8.26, via_ir, cancun)
│   ├── src/
│   │   ├── Toki.sol            # sqrt bonding-curve chip token (native OKB mint)
│   │   ├── xToki.sol           # battle game: open/join/settle/claim + referral + deflation
│   │   ├── OkbPriceOracle.sol  # push oracle (settler feeds Pyth Hermes OKB/USD)
│   │   ├── TokiFeeHook.sol     # v4 hook: swap takes 0.3% → treasury
│   │   ├── interfaces/
│   ├── test/                   # Toki.t.sol(10) · xToki.t.sol(6)
│   ├── script/                 # DeployV4 / AddLiquidityV4 / RemoveLiquidityV4 / SwapV4 …
│   └── foundry.toml
├── frontend/                   # Next.js 14 + wagmi v2 + RainbowKit v2 (OKX wallet first)
│   ├── app/                        # lobby / open / battle / leaderboard / referral / claim / whitepaper / admin
│   ├── components/                 # MintCard, BondingCurveChart, Navbar, BattleCard …
│   └── lib/                        # wagmi config, ABI, Pyth Hermes client, i18n(zh/en), hooks
└── bot/                        # settler.mjs: price feeding + auto settle (Railway 24/7)
```

## 🧱 Tech stack

| Layer | Tech |
| --- | --- |
| Contracts | Solidity 0.8.26 · Foundry (via_ir, cancun) · OpenZeppelin v5 · OZ uniswap-hooks · Uniswap v4 |
| Oracle | push (OkbPriceOracle) + Pyth **Hermes** OKB/USD (off-chain, fed by the bot) |
| Frontend | Next.js 14 · React 18 · TypeScript · TailwindCSS · i18n (zh/en) |
| Web3 | wagmi v2 · viem v2 · RainbowKit v2 (OKX / MetaMask / WalletConnect / Injected) · TanStack Query |
| Bot | Node + viem (price feeding + settle) |

---

## 🚀 Quick start

> Requires: [Node 18+](https://nodejs.org), [Foundry](https://book.getfoundry.sh/getting-started/installation). On Windows, Git Bash / WSL runs Foundry most smoothly.

### 1) Contracts

`lib/` and `node_modules/` are not committed, so install them first (forge install / npm i), then:

```bash
cd contracts
forge build
# Note: a full forge test cold-compiles a broken lib submodule. Use sparse (single contract):
forge test --match-contract TokiTest -vvv        # 10 passed
forge test --match-contract xTokiTest -vvv   # 6 passed
```

### 2) Deploy to X Layer mainnet (canonical v4)

```bash
cd contracts
cp .env.example .env   # fill PRIVATE_KEY(deployer/treasury), SETTLER(oracle updater address), optional TREASURY/FEE_BPS/MIN_WAGER
forge script script/DeployV4.s.sol:DeployV4 --rpc-url https://rpc.xlayer.tech --broadcast
```

`DeployV4` will: deploy Toki + OkbPriceOracle + TokiFeeHook (CREATE2 address mining) → seed mint → initialize the native-OKB pool → use `LiquidityAmounts` to compute the correct L and add LP → deploy xToki + `setGame`. Put the printed addresses into the frontend / bot env.

> Simulate (no on-chain tx): drop `--broadcast` to fork mainnet state and run once. Adding / removing LP and test swaps live in `AddLiquidityV4` / `RemoveLiquidityV4` / `SwapV4` respectively.

### 3) Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
# fill:
#   NEXT_PUBLIC_CHAIN_ID=196
#   NEXT_PUBLIC_RPC_URL=https://rpc.xlayer.tech
#   NEXT_PUBLIC_GAME_ADDRESS / NEXT_PUBLIC_TOKEN_ADDRESS / NEXT_PUBLIC_OKB_ORACLE
#   NEXT_PUBLIC_SWAP_ROUTER / NEXT_PUBLIC_HOOK_ADDRESS        ← v4 secondary pool (for selling)
#   NEXT_PUBLIC_WC_PROJECT_ID=<get from cloud.reown.com; only needed for OKX mobile / WalletConnect>
npm run dev   # http://localhost:3000
```

> The OKX **desktop extension** connects without a projectId (injected); OKX **mobile / QR scan** needs a real `NEXT_PUBLIC_WC_PROJECT_ID`.

### 4) Settler bot (price feeding + auto settle)

```bash
cd bot
npm install
cp .env.example .env   # SETTLER_PRIVATE_KEY(= oracle updater) / XTOKI_GAME_ADDRESS / OKB_ORACLE / RPC_URL / CHAIN_ID=196 / SETTLER_POLL_MS
node settler.mjs
```

Deploy to Railway (set Root Directory to `bot`) for 24/7. See [bot/README.md](bot/README.md) for details.

---

## 🧠 Design trade-offs

- **Push oracle instead of on-chain Pyth**: there is no Pyth on X Layer, so the settler bot feeds the real Hermes price. Semi-trusted (the updater feeds prices). `MAX_PRICE_AGE` guards against staleness; `priceNoOlderThan` reverts when too old, so join/settle never uses a bad price.
- **Charge + burn at open**: the fee is taken once in `joinBattle`, burned on the spot (deflation) + paid to referrers, with no waiting for claim — keeps the pace fast.
- **No ties**: when prices are exactly equal the block count is extended and the next reading decides → there is always a winner.
- **Real Uniswap v4 + native OKB**: runs on the official canonical PoolManager, with OKB as currency0 (address(0)); TokiFeeHook uses ERC-6909 claims to save gas when collecting fees.
- **Sqrt bonding curve (concave)**: higher unit price early → raises more funds for the treasury / reserve early on; the mint binary search needs only sqrt.

## 🔐 Security

- `Ownable` (game) / treasury-gated (token reserve) / updater-gated (oracle) — separated permissions. Fee hard cap 5%.
- **Least-privilege role keys**: the settler (oracle updater) is a separate low-privilege key that can only `setPrice`; a leak at worst feeds wrong prices; **do not** put the deployer / treasury key on the bot / Railway.
- The oracle `updater` and the game `oracle` are both **immutable** → swapping the settler = redeploying the whole set.
- The treasury can withdraw the reserve / is the sole LP (rug risk concentrated on the owner, relying on the deployer's self-discipline).
- ⚠️ Not formally audited — please don't put in large amounts of real funds.

## 🛠️ Troubleshooting (local TLS)

Corporate networks / antivirus intercepting TLS can make `npm install` report `UNABLE_TO_VERIFY_LEAF_SIGNATURE` and `foundryup`/`curl` report `CRYPT_E_NO_REVOCATION_CHECK`:

```bash
npm config set strict-ssl false
echo "ssl-no-revoke" > ~/.curlrc
# Node fetch (bot feeding Hermes): NODE_TLS_REJECT_UNAUTHORIZED=0 (settler.mjs already sets it, for local demo use)
```

> The proper way is to add your company root CA to `NODE_EXTRA_CA_CERTS` rather than leaving strict-ssl off long-term.

---

*Not investment advice. Have fun ⚡*
