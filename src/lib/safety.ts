export type VerdictLevel = 'LOOKS_SAFE' | 'CAUTION' | 'HIGH_RISK';
export type CheckStatus = 'pass' | 'warn' | 'danger';

export interface SafetyCheckItem {
  id: string;
  question: string;
  status: CheckStatus;
  headline: string;
  plainExplanation: string;
  metricLabel: string;
}

export interface SafetyReport {
  checkedAt: string;
  apiMode: 'pro' | 'demo' | 'public';
  token: {
    mint: string;
    symbol: string;
    name: string;
    imageUrl: string | null;
    priceUsd: number;
    priceChange24h: number;
    marketCapUsd: number;
    totalLiquidityUsd: number;
    topPoolLiquidityUsd: number;
    topPoolAddress: string | null;
    topPoolDex: string | null;
    volume24hUsd: number;
    ageHours: number | null;
    ageLabel: string;
    holderCount: number | null;
    top10HolderPct: number | null;
    gtScore: number | null;
  };
  onchainRpc: {
    verifiedOnMainnet: boolean;
    mintAuthorityEnabled: boolean | null;
    freezeAuthorityEnabled: boolean | null;
    decimals: number | null;
  };
  orderflow: {
    buys24h: number;
    sells24h: number;
    buySharePct: number;
    recentTradeCount: number;
    recentSellSharePct: number;
  };
  topHolders: {
    rank: number;
    address: string;
    label: string | null;
    percentage: number;
    valueUsd: number;
  }[];
  safetyScore: number;
  verdict: VerdictLevel;
  verdictTitle: string;
  verdictSummary: string;
  checks: SafetyCheckItem[];
}

export function fmtUsdPlain(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '$0';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.0001) return `$${v.toFixed(4)}`;
  return `$${v.toExponential(2)}`;
}

export function formatAgeLabel(ageHours: number | null): string {
  if (ageHours === null) return 'Unknown age';
  if (ageHours < 1) return 'Under 1 hour old';
  if (ageHours < 24) return `${Math.round(ageHours)} hours old`;
  const days = Math.round(ageHours / 24);
  if (days < 60) return `${days} days old`;
  const months = Math.round(days / 30);
  if (months < 24) return `${months} months old`;
  return `${(days / 365).toFixed(1)} years old`;
}

export function buildSafetyReport(params: {
  apiMode: 'pro' | 'demo' | 'public';
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  priceChange24h: number;
  marketCapUsd: number;
  totalLiquidityUsd: number;
  topPoolLiquidityUsd: number;
  topPoolAddress: string | null;
  topPoolDex: string | null;
  volume24hUsd: number;
  ageHours: number | null;
  holderCount: number | null;
  top10HolderPct: number | null;
  gtScore: number | null;
  verifiedOnMainnet: boolean;
  mintAuthorityEnabled: boolean | null;
  freezeAuthorityEnabled: boolean | null;
  decimals: number | null;
  buys24h: number;
  sells24h: number;
  recentTradeCount: number;
  recentSellSharePct: number;
  topHolders: SafetyReport['topHolders'];
}): SafetyReport {
  const checks: SafetyCheckItem[] = [];
  let score = 100;
  let hasDanger = false;
  let warnCount = 0;

  // Check 1: Mint & Freeze Authority (Live Solana Mainnet RPC + CoinGecko Security)
  if (params.mintAuthorityEnabled === true || params.freezeAuthorityEnabled === true) {
    const both = params.mintAuthorityEnabled && params.freezeAuthorityEnabled;
    const isMintOnly = params.mintAuthorityEnabled && !params.freezeAuthorityEnabled;
    // Regulated RWA / Stablecoins sometimes have freeze/mint authority (e.g. USDC, NVDAx),
    // so if liquidity is > $1M and age > 30d we warn rather than call it a rug.
    const isEstablishedAsset =
      params.topPoolLiquidityUsd >= 500_000 && (params.ageHours ?? 0) >= 720;

    if (isEstablishedAsset) {
      warnCount++;
      score -= 10;
      checks.push({
        id: 'authority',
        question: 'Can the creator print more tokens or freeze wallets?',
        status: 'warn',
        headline: 'Issuer controls are active (common for tokenized stocks & stablecoins)',
        plainExplanation: both
          ? 'The issuer can mint new tokens or freeze accounts on Solana. This is normal for regulated assets like stablecoins or tokenized stocks, so make sure you trust the issuer.'
          : isMintOnly
          ? 'The issuer retains mint authority on Solana, which is standard for backed/regulated tokens.'
          : 'The issuer retains freeze authority on Solana for compliance.',
        metricLabel: params.verifiedOnMainnet ? 'Verified on Solana RPC' : 'CoinGecko Security',
      });
    } else {
      hasDanger = true;
      score -= 35;
      checks.push({
        id: 'authority',
        question: 'Can the creator print more tokens or freeze wallets?',
        status: 'danger',
        headline: both
          ? 'Yes — creator can both print infinite supply and freeze your tokens'
          : isMintOnly
          ? 'Yes — creator can still mint unlimited new tokens'
          : 'Yes — creator can freeze your wallet from selling',
        plainExplanation:
          'Active mint or freeze authority on an unproven token means the deployer could dilute holders or block you from selling at any time.',
        metricLabel: 'Authority ACTIVE',
      });
    }
  } else if (params.mintAuthorityEnabled === false && params.freezeAuthorityEnabled === false) {
    checks.push({
      id: 'authority',
      question: 'Can the creator print more tokens or freeze wallets?',
      status: 'pass',
      headline: 'No — both mint and freeze authorities are permanently revoked',
      plainExplanation:
        'Verified directly on Solana mainnet: nobody can secretly print new tokens or lock your wallet from selling.',
      metricLabel: params.verifiedOnMainnet ? 'Verified on Solana RPC' : 'Revoked',
    });
  } else {
    warnCount++;
    score -= 8;
    checks.push({
      id: 'authority',
      question: 'Can the creator print more tokens or freeze wallets?',
      status: 'warn',
      headline: 'Could not verify onchain authority right now',
      plainExplanation:
        'Solana RPC did not return authority data for this mint. Double-check on Solscan before buying.',
      metricLabel: 'Unverified',
    });
  }

  // Check 2: Pool Liquidity (Can you actually sell later?)
  const liq = Math.max(params.topPoolLiquidityUsd, params.totalLiquidityUsd * 0.5);
  if (liq >= 250_000) {
    checks.push({
      id: 'liquidity',
      question: 'Is there enough real money in the pool to sell easily?',
      status: 'pass',
      headline: `Deep liquidity (${fmtUsdPlain(params.topPoolLiquidityUsd)} in top pool)`,
      plainExplanation:
        'Everyday buys and sells ($100–$5,000) will go through smoothly with minimal price impact.',
      metricLabel: `${fmtUsdPlain(params.topPoolLiquidityUsd)} pool`,
    });
  } else if (liq >= 35_000) {
    warnCount++;
    score -= 16;
    checks.push({
      id: 'liquidity',
      question: 'Is there enough real money in the pool to sell easily?',
      status: 'warn',
      headline: `Moderate liquidity (${fmtUsdPlain(params.topPoolLiquidityUsd)} in top pool)`,
      plainExplanation:
        'Small trades ($50–$500) are fine, but larger orders could noticeably move the price against you.',
      metricLabel: `${fmtUsdPlain(params.topPoolLiquidityUsd)} pool`,
    });
  } else {
    hasDanger = true;
    score -= 32;
    checks.push({
      id: 'liquidity',
      question: 'Is there enough real money in the pool to sell easily?',
      status: 'danger',
      headline: `Very thin pool (${fmtUsdPlain(params.topPoolLiquidityUsd)} liquidity)`,
      plainExplanation:
        'There is very little cash backing this token. Even a modest buy or sell can crash the price, and you may struggle to exit.',
      metricLabel: `${fmtUsdPlain(params.topPoolLiquidityUsd)} — Thin`,
    });
  }

  // Check 3: Trading History / Age
  const ageLabel = formatAgeLabel(params.ageHours);
  if (params.ageHours !== null && params.ageHours >= 336) {
    // >= 14 days
    checks.push({
      id: 'age',
      question: 'Has this token survived past the initial launch hype?',
      status: 'pass',
      headline: `Established trading history (${ageLabel})`,
      plainExplanation:
        'Most Solana scam tokens collapse within the first 48 hours. This pool has stayed active well beyond launch.',
      metricLabel: ageLabel,
    });
  } else if (params.ageHours !== null && params.ageHours >= 48) {
    warnCount++;
    score -= 14;
    checks.push({
      id: 'age',
      question: 'Has this token survived past the initial launch hype?',
      status: 'warn',
      headline: `Relatively new token (${ageLabel})`,
      plainExplanation:
        'Still in its early phase — volatility is high and liquidity can leave quickly if attention fades.',
      metricLabel: ageLabel,
    });
  } else {
    hasDanger = true;
    score -= 26;
    checks.push({
      id: 'age',
      question: 'Has this token survived past the initial launch hype?',
      status: 'danger',
      headline: `Brand-new launch (${ageLabel})`,
      plainExplanation:
        'The vast majority of brand-new Solana launches lose most of their value within hours. Treat this as extreme speculation.',
      metricLabel: ageLabel,
    });
  }

  // Check 4: Recent Buy vs. Sell Pressure
  const total24 = params.buys24h + params.sells24h;
  const buySharePct = total24 > 0 ? Math.round((params.buys24h / total24) * 100) : 50;
  if (total24 >= 20 && buySharePct >= 44) {
    checks.push({
      id: 'orderflow',
      question: 'Are traders buying normally, or rushing for the exit?',
      status: 'pass',
      headline: `Healthy two-way trading (${buySharePct}% buys over 24h)`,
      plainExplanation: `Active participation with ${params.buys24h.toLocaleString()} buys and ${params.sells24h.toLocaleString()} sells in the last 24 hours — no panic dump detected.`,
      metricLabel: `${buySharePct}% buys`,
    });
  } else if (total24 < 10) {
    warnCount++;
    score -= 12;
    checks.push({
      id: 'orderflow',
      question: 'Are traders buying normally, or rushing for the exit?',
      status: 'warn',
      headline: 'Very quiet trading activity',
      plainExplanation:
        'Only a handful of trades occurred recently. Low activity means you might wait or take a steep discount to sell.',
      metricLabel: `${total24} swaps / 24h`,
    });
  } else if (buySharePct < 35) {
    warnCount++;
    score -= 18;
    checks.push({
      id: 'orderflow',
      question: 'Are traders buying normally, or rushing for the exit?',
      status: 'danger',
      headline: `Heavy selling pressure (${100 - buySharePct}% sells over 24h)`,
      plainExplanation:
        'Sellers are heavily outnumbering buyers right now. Buying into a heavy sell wave often results in immediate losses.',
      metricLabel: `${100 - buySharePct}% sells`,
    });
  } else {
    warnCount++;
    score -= 8;
    checks.push({
      id: 'orderflow',
      question: 'Are traders buying normally, or rushing for the exit?',
      status: 'warn',
      headline: `Slightly more sellers than buyers (${buySharePct}% buys)`,
      plainExplanation:
        'Modest net selling over the last 24 hours — worth watching price stability before jumping in.',
      metricLabel: `${buySharePct}% buys`,
    });
  }

  // Check 5: Holder Concentration & CoinGecko GT Trust Score
  const top10 = params.top10HolderPct;
  const gt = params.gtScore;
  const holdersText = params.holderCount
    ? `${params.holderCount.toLocaleString()} holders`
    : 'Holder data indexed';

  if (top10 !== null && top10 >= 80 && (params.holderCount ?? 0) < 5000) {
    hasDanger = true;
    score -= 22;
    checks.push({
      id: 'holders',
      question: 'Do a tiny group of wallets control most of the supply?',
      status: 'danger',
      headline: `Top 10 wallets hold ${top10.toFixed(1)}% of all tokens`,
      plainExplanation:
        'Ownership is heavily concentrated among a few accounts. If even one whale dumps, the price can collapse instantly.',
      metricLabel: `Top 10: ${top10.toFixed(0)}%`,
    });
  } else if ((gt !== null && gt >= 75) || (params.holderCount ?? 0) >= 25_000) {
    checks.push({
      id: 'holders',
      question: 'Do a tiny group of wallets control most of the supply?',
      status: 'pass',
      headline: `Broad community ownership (${holdersText})`,
      plainExplanation:
        top10 !== null
          ? `Widely held across Solana (${holdersText}). Top 10 addresses hold ${top10.toFixed(1)}% (often includes DEX vaults, treasuries, and exchange wallets).`
          : `Strong CoinGecko security profile (${gt ? `GT Score ${Math.round(gt)}/100` : holdersText}).`,
      metricLabel: gt ? `GT Score ${Math.round(gt)}/100` : holdersText,
    });
  } else {
    warnCount++;
    score -= 10;
    checks.push({
      id: 'holders',
      question: 'Do a tiny group of wallets control most of the supply?',
      status: 'warn',
      headline:
        top10 !== null
          ? `Moderate concentration (Top 10 hold ${top10.toFixed(1)}%)`
          : `Limited holder history (${holdersText})`,
      plainExplanation:
        'Not yet widely distributed across thousands of wallets — keep position sizes small.',
      metricLabel: top10 !== null ? `Top 10: ${top10.toFixed(0)}%` : holdersText,
    });
  }

  const safetyScore = Math.max(5, Math.min(100, Math.round(score)));

  let verdict: VerdictLevel = 'LOOKS_SAFE';
  let verdictTitle = 'Looks Safe to Trade';
  let verdictSummary =
    'Deep liquidity, established trading history, and clean onchain safety signals. Standard market price risk still applies.';

  if (hasDanger || safetyScore < 55) {
    verdict = 'HIGH_RISK';
    verdictTitle = 'High Risk — Think Twice';
    verdictSummary =
      'One or more major red flags triggered (thin liquidity, brand-new launch, or active creator controls). Only risk money you are prepared to lose.';
  } else if (warnCount >= 2 || safetyScore < 78) {
    verdict = 'CAUTION';
    verdictTitle = 'Proceed with Caution';
    verdictSummary =
      'No critical rug-pull block detected, but a few caution flags exist. Start small and check your estimated price impact below.';
  }

  return {
    checkedAt: new Date().toISOString(),
    apiMode: params.apiMode,
    token: {
      mint: params.mint,
      symbol: params.symbol,
      name: params.name,
      imageUrl: params.imageUrl,
      priceUsd: params.priceUsd,
      priceChange24h: params.priceChange24h,
      marketCapUsd: params.marketCapUsd,
      totalLiquidityUsd: params.totalLiquidityUsd,
      topPoolLiquidityUsd: params.topPoolLiquidityUsd,
      topPoolAddress: params.topPoolAddress,
      topPoolDex: params.topPoolDex,
      volume24hUsd: params.volume24hUsd,
      ageHours: params.ageHours,
      ageLabel,
      holderCount: params.holderCount,
      top10HolderPct: params.top10HolderPct,
      gtScore: params.gtScore,
    },
    onchainRpc: {
      verifiedOnMainnet: params.verifiedOnMainnet,
      mintAuthorityEnabled: params.mintAuthorityEnabled,
      freezeAuthorityEnabled: params.freezeAuthorityEnabled,
      decimals: params.decimals,
    },
    orderflow: {
      buys24h: params.buys24h,
      sells24h: params.sells24h,
      buySharePct,
      recentTradeCount: params.recentTradeCount,
      recentSellSharePct: params.recentSellSharePct,
    },
    topHolders: params.topHolders,
    safetyScore,
    verdict,
    verdictTitle,
    verdictSummary,
    checks,
  };
}
