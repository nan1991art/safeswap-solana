Warning: fs was declared with const; use let for reassignable variables.
# SafeSwap — Plain-English Solana Pre-Swap Safety Check

**SafeSwap** is a simple, everyday consumer companion for Solana built for the **Superteam × CoinGecko Long Tail Hackathon (Consumer Apps Track)**.

Newcomers to Solana shouldn't have to decode ten-tab trading terminals or raw JSON just to know if a token is safe to buy. Paste any Solana token address — or simply type a name like `JUP`, `BONK`, or `NVDAx` — and SafeSwap returns a **3-second traffic-light safety verdict** (`Looks Safe`, `Proceed with Caution`, or `High Risk — Think Twice`) written in plain English.

> **Data by Coingecko API** — Token security metadata, top pools, holder distribution, recent swap pressure, and search are powered by the [CoinGecko API](https://www.coingecko.com/en/api).

---

## Key Features

1. **Zero-Jargon Traffic-Light Verdict**:
   - Translates live onchain security, liquidity, token age, sell pressure, and holder distribution into 5 everyday questions anyone can understand without crypto experience.
   - Supports searching by **human-readable symbol/name** (`JUP`, `BONK`, `NVDAx`), pasting any Solana mint address, or clicking **"Test a Brand-New Launch"** to inspect a live just-minted Solana token.
2. **Live Solana Mainnet Authority Verification**:
   - Queries Solana Mainnet RPC (`@solana/web3.js` `getParsedAccountInfo`) directly to verify whether `mintAuthority` or `freezeAuthority` is active onchain — with smart handling for regulated tokenized stocks & stablecoins.
3. **"How Much Are You Thinking of Spending?" Pre-Swap Impact**:
   - Converts top-pool liquidity into plain-English warnings for `$50`–`$5,000` buys so everyday users know *before* swapping if a thin pool will eat their order.
4. **Solana Actions / Blink Ready & Shareable Safety Links**:
   - Exposes official Solana Actions manifest (`GET /actions.json`) and Blink metadata (`GET /api/actions/check?mint=...`), plus 1-click **"Share Safety Report"** (`/?mint=...`) and direct **Jupiter** swap links.

---

## Screenshots

| Green Verdict — Established Token (`JUP`) | Red Verdict — Live Brand-New Solana Launch |
| --- | --- |
| ![SafeSwap Safe Verdict](docs/screenshots/01-safe-jup.png) | ![SafeSwap High Risk Launch](docs/screenshots/02-high-risk-new.png) |

| Tokenized Stock Check (`NVDAx`) + Spend Impact | Collapsible Onchain Proof & Top Holders |
| --- | --- |
| ![SafeSwap NVDAx Check](docs/screenshots/03-nvdax-stock.png) | ![SafeSwap Onchain Details](docs/screenshots/04-onchain-details.png) |

---

## How Coingecko API is Used

All CoinGecko requests execute inside server-side Next.js API routes (`src/lib/coingecko.ts`, `src/app/api/check/route.ts`) with TTL caching so API keys are **never exposed to the client**.

- **`/onchain/search/pools?query={q}&network=solana`**: Resolves beginner-friendly token names/symbols (e.g. `BONK`, `NVDAx`) to Solana mint addresses.
- **`/onchain/networks/solana/new_pools`**: Powers the 1-click *"Test a Brand-New Launch"* button so users can see real-time risk detection on tokens minted minutes ago.
- **`/onchain/networks/solana/tokens/{mint}/info`** & **`/onchain/networks/solana/tokens/{mint}`**: Supplies token identity, GT trust score, holder count, top-10 concentration, and price/volume metadata.
- **`/onchain/networks/solana/tokens/{mint}/pools?sort=h24_volume_usd_desc`**: Measures primary pool liquidity, pool age, and 24h buy/sell counts.
- **`/onchain/networks/solana/tokens/{mint}/top_holders`** & **`/onchain/networks/solana/pools/{pool}/trades`**: Surfaces top holder wallets and immediate swap pressure.

When `COINGECKO_API_KEY` is configured (`COINGECKO_API_TIER=pro`), all requests route through `https://pro-api.coingecko.com/api/v3/onchain/...`. Without a key, SafeSwap falls back to CoinGecko public endpoints so judges can test immediately.

---

## How Solana is Used

- **Direct Solana Mainnet RPC (`@solana/web3.js`)**: `GET /api/check` executes live `getParsedAccountInfo` calls on the SPL Mint account to independently verify `mintAuthority` and `freezeAuthority` directly on Solana mainnet.
- **Solana Actions / Blinks**: Implements `GET /actions.json` and `GET /api/actions/check?mint=...` with Solana Actions CORS headers (`X-Action-Version`, `X-Blockchain-Ids`).
- **Solana Wallet & Swap Flow**: Connects Phantom / Solflare browser wallets (`window.solana`) and links directly to Jupiter (`jup.ag`) and Solscan.

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Optionally add your CoinGecko Analyst/Pro API key to `.env.local` (never commit `.env.local`):
```env
COINGECKO_API_KEY=your_key_here
COINGECKO_API_TIER=pro
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

### 3. Run locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Attribution

Data by [Coingecko API](https://www.coingecko.com/en/api). Built for the Superteam × CoinGecko Long Tail Hackathon (Dec 1–15, 2026).
