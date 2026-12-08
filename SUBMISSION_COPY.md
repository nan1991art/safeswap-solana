# SafeSwap — Superteam Earn Submission Copy (Consumer Apps Track)

## Track URL
https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/

## 1. Project name and one-line pitch
SafeSwap — A plain-English Solana pre-swap safety checker & Blink companion that tells everyday users in 3 seconds if a token is safe to buy, without jargon or ten-tab dashboards.

## 2. What role does Coingecko API play in your project?
CoinGecko Onchain API powers all token intelligence strictly via server-side Next.js API routes with TTL caching (zero client key exposure). We use /onchain/search/pools so beginners can search by token name (JUP, BONK, NVDAx) instead of 44-char addresses, /onchain/networks/solana/new_pools for 1-click live new-launch testing, /onchain/networks/solana/tokens/{mint}/info and /top_holders for GT security score and holder concentration, and /tokens/{mint}/pools + /pools/{pool}/trades to translate real liquidity, pool age, and recent sell pressure into plain English.

## 3. How does your project use Solana?
SafeSwap runs live Solana Mainnet RPC getParsedAccountInfo calls via @solana/web3.js on every token check to independently verify mintAuthority and freezeAuthority directly onchain. It also implements Solana Actions / Blink endpoints (/actions.json and /api/actions/check?mint=...), connects Phantom/Solflare browser wallets, and links users directly to Jupiter swaps and Solscan.

## 4. Any feedback on building with Coingecko API?
Combining /onchain/networks/solana/tokens/{mint}/info (which returns GT score, holder distribution, and security flags) with /search/pools and /new_pools under one Analyst Pro key made it super clean to build a beginner-first consumer safety flow that handles blue chips, tokenized stocks (NVDAx), and minute-old Solana launches seamlessly.

## 5. Anything Else?
Designed specifically around the Consumer Apps lens ("could someone new to crypto use it without help?"): single clean search bar, traffic-light verdict, 5 plain-English questions, an interactive "How much are you spending?" impact check, and a collapsible technical drawer for power users. Click "Test a Brand-New Launch" to see an instant High Risk red verdict in action.

---

## Short X Tweet (Guaranteed < 230 chars)
Just shipped SafeSwap for @coingecko_api × @superteam Long Tail on @solana!

Check any Solana token in 3 seconds before you buy:
• Plain-English safety verdict
• Live Solana RPC mint/freeze check
• Pre-swap spend impact & Blink ready

Data by Coingecko API
https://你的Vercel网址
