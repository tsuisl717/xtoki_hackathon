# xToki settler bot

A standalone bot: there is no Pyth on X Layer, so this bot acts as the "**price feeder + auto settler**". Every `SETTLER_POLL_MS`:

1. Fetch the real **Pyth Hermes** OKB/USD price → `OkbPriceOracle.setPrice()` (battle start / settle reads this);
2. Scan xToki, and when an active battle has reached its block (`block.number >= expiryBlock`), call `settle()`.

The settler account = the oracle `updater` (least-privilege, can only `setPrice`), and needs a little X Layer OKB for gas. It can be deployed to Railway or similar platforms for unattended 24/7 operation.

## Run locally

```bash
cd bot
npm install
cp .env.example .env   # fill in the env vars below
node settler.mjs
```

Env vars (`bot/.env` or Railway Variables):

| Var | Description |
| --- | --- |
| `SETTLER_PRIVATE_KEY` | settler private key (= oracle updater, needs a little OKB for gas) ★ |
| `XTOKI_GAME_ADDRESS` | xToki game contract address ★ |
| `OKB_ORACLE` | OkbPriceOracle contract address ★ |
| `RPC_URL` | X Layer RPC (mainnet `https://rpc.xlayer.tech`) |
| `CHAIN_ID` | `196` (mainnet) / `1952` (testnet) — the signing chainId must match the RPC |
| `SETTLER_POLL_MS` | poll interval (default 8000; can be sparser, within `MAX_PRICE_AGE=300s`) |

> The service URL (the domain Railway gives you) serves a health-status JSON (settler address / latest price / number of battles settled).

## Deploy to Railway (recommended, 24/7)

1. Push the repo to GitHub.
2. Railway → **New Project → Deploy from GitHub repo** → pick the repo.
3. **Settings → Root Directory** set to `bot` (installs only the bot deps).
4. Node is auto-detected: `npm install` + `npm start`.
5. **Variables**: add the env vars above.
6. Deploy → Logs should show the price-feed log (`OKB $… fed to oracle | block … | N battles`).

## Important

- The settler account needs X Layer OKB (each setPrice / settle on X Layer costs ~0.000002 OKB; tighter polling uses more).
- **Do not run two instances with the same settler key locally and on Railway at the same time** → nonce clashes.
- Use a **dedicated, low-balance key that is not the deployer/treasury** as the settler. Railway Variables are stored encrypted — don't commit them to git.
- The oracle `updater` is immutable: to swap the settler key you must redeploy the oracle + game together (game.oracle is also immutable).
