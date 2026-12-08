import { NextRequest, NextResponse } from 'next/server';
import { Connection, PublicKey } from '@solana/web3.js';
import {
  fetchOnchain,
  getApiMode,
  type RawPoolsResponse,
  type RawTokenInfoResponse,
  type RawTokenOverviewResponse,
  type RawTopHoldersResponse,
  type RawTradesResponse,
} from '@/lib/coingecko';
import { buildSafetyReport } from '@/lib/safety';

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function toNum(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === 'number' ? v : Number.parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function stripSolanaPrefix(id?: string): string {
  if (!id) return '';
  return id.startsWith('solana_') ? id.slice('solana_'.length) : id;
}

async function resolveQueryToMint(query: string): Promise<string | null> {
  if (query === 'random_new') {
    const fresh = await fetchOnchain<RawPoolsResponse>('/networks/solana/new_pools?page=1', 30);
    const candidate = (fresh.data || []).find(
      (p) =>
        p.attributes?.reserve_in_usd &&
        toNum(p.attributes.reserve_in_usd) > 300 &&
        p.relationships?.base_token?.data?.id
    );
    return candidate ? stripSolanaPrefix(candidate.relationships?.base_token?.data?.id) : null;
  }

  if (BASE58_REGEX.test(query)) {
    return query;
  }

  // Search by human-readable name or symbol on Solana
  const searchRes = await fetchOnchain<RawPoolsResponse>(
    `/search/pools?query=${encodeURIComponent(query)}&network=solana&page=1`,
    60
  );
  const firstPool = (searchRes.data || []).find((p) => p.relationships?.base_token?.data?.id);
  return firstPool ? stripSolanaPrefix(firstPool.relationships?.base_token?.data?.id) : null;
}

async function inspectMintOnSolanaRpc(mint: string): Promise<{
  verified: boolean;
  mintAuthorityEnabled: boolean | null;
  freezeAuthorityEnabled: boolean | null;
  decimals: number | null;
}> {
  try {
    const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');
    const pubkey = new PublicKey(mint);
    const accountInfo = await connection.getParsedAccountInfo(pubkey);
    const parsed = accountInfo.value?.data;
    if (parsed && typeof parsed === 'object' && 'parsed' in parsed) {
      const info = (parsed as { parsed?: { info?: Record<string, unknown> } }).parsed?.info;
      if (info) {
        return {
          verified: true,
          mintAuthorityEnabled: Boolean(info.mintAuthority),
          freezeAuthorityEnabled: Boolean(info.freezeAuthority),
          decimals: typeof info.decimals === 'number' ? info.decimals : null,
        };
      }
    }
  } catch {
    // Graceful fallback to CoinGecko security metadata if RPC times out
  }
  return {
    verified: false,
    mintAuthorityEnabled: null,
    freezeAuthorityEnabled: null,
    decimals: null,
  };
}

export async function GET(request: NextRequest) {
  const rawQuery =
    request.nextUrl.searchParams.get('q')?.trim() ||
    request.nextUrl.searchParams.get('mint')?.trim() ||
    'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

  try {
    const mint = await resolveQueryToMint(rawQuery);
    if (!mint || !BASE58_REGEX.test(mint)) {
      return NextResponse.json(
        {
          error: `Could not find a Solana token matching "${rawQuery}". Try a symbol like JUP, BONK, NVDAx, or paste a Solana token address.`,
        },
        { status: 404 }
      );
    }

    const [rpcCheck, infoRes, overviewRes, poolsRes, holdersRes] = await Promise.all([
      inspectMintOnSolanaRpc(mint),
      fetchOnchain<RawTokenInfoResponse>(`/networks/solana/tokens/${mint}/info`, 120).catch(
        () => ({}) as RawTokenInfoResponse
      ),
      fetchOnchain<RawTokenOverviewResponse>(`/networks/solana/tokens/${mint}`, 60).catch(
        () => ({}) as RawTokenOverviewResponse
      ),
      fetchOnchain<RawPoolsResponse>(
        `/networks/solana/tokens/${mint}/pools?sort=h24_volume_usd_desc&page=1`,
        60
      ).catch(() => ({ data: [] }) as RawPoolsResponse),
      fetchOnchain<RawTopHoldersResponse>(`/networks/solana/tokens/${mint}/top_holders`, 180).catch(
        () => ({}) as RawTopHoldersResponse
      ),
    ]);

    const infoAttr = infoRes.data?.attributes;
    const overviewAttr = overviewRes.data?.attributes;

    // Pick best legitimate pool (skip corrupted spam pools with fake $1B liquidity & tiny vol)
    const validPools = (poolsRes.data || []).filter((p) => {
      const liq = toNum(p.attributes?.reserve_in_usd);
      const vol = toNum(p.attributes?.volume_usd?.h24);
      if (liq > 250_000_000 && vol < 15_000_000) return false;
      return liq > 0;
    });

    const topPool = validPools[0] || poolsRes.data?.[0];
    const topPoolAddress = topPool?.attributes?.address || null;
    const topPoolLiquidityUsd = toNum(topPool?.attributes?.reserve_in_usd);
    const topPoolDex = topPool?.relationships?.dex?.data?.id || null;

    // Fetch live recent trades from top pool to measure immediate sell pressure
    let recentTradeCount = 0;
    let recentSellSharePct = 50;
    if (topPoolAddress) {
      const tradesRes = await fetchOnchain<RawTradesResponse>(
        `/networks/solana/pools/${topPoolAddress}/trades`,
        45
      ).catch(() => ({ data: [] }));
      const trades = tradesRes.data || [];
      recentTradeCount = trades.length;
      if (trades.length > 0) {
        const sells = trades.filter((t) => t.attributes?.kind === 'sell').length;
        recentSellSharePct = Math.round((sells / trades.length) * 100);
      }
    }

    // Age from oldest or primary pool created_at
    const createdDates = validPools
      .map((p) => p.attributes?.pool_created_at)
      .filter((d): d is string => Boolean(d))
      .map((d) => new Date(d).getTime())
      .filter((t) => Number.isFinite(t));

    const oldestTs = createdDates.length > 0 ? Math.min(...createdDates) : null;
    const ageHours =
      oldestTs !== null ? Math.max(0.1, (Date.now() - oldestTs) / (1000 * 60 * 60)) : null;

    // Combine Solana Mainnet RPC authority check with CoinGecko Token Info metadata
    const cgMintAuth =
      infoAttr?.mint_authority === 'yes'
        ? true
        : infoAttr?.mint_authority === 'no'
        ? false
        : null;
    const cgFreezeAuth =
      infoAttr?.freeze_authority === 'yes'
        ? true
        : infoAttr?.freeze_authority === 'no'
        ? false
        : null;

    const mintAuthorityEnabled = rpcCheck.verified ? rpcCheck.mintAuthorityEnabled : cgMintAuth;
    const freezeAuthorityEnabled = rpcCheck.verified
      ? rpcCheck.freezeAuthorityEnabled
      : cgFreezeAuth;

    const topHolders = (holdersRes.data?.attributes?.holders || []).slice(0, 6).map((h) => ({
      rank: h.rank,
      address: h.address,
      label: h.label || null,
      percentage: toNum(h.percentage),
      valueUsd: toNum(h.value),
    }));

    const top10PctRaw = infoAttr?.holders?.distribution_percentage?.top_10;
    const top10HolderPct =
      top10PctRaw !== null && top10PctRaw !== undefined
        ? toNum(top10PctRaw)
        : topHolders.length > 0
        ? Math.round(topHolders.reduce((s, h) => s + h.percentage, 0) * 10) / 10
        : null;

    const buys24h = topPool?.attributes?.transactions?.h24?.buys ?? 0;
    const sells24h = topPool?.attributes?.transactions?.h24?.sells ?? 0;

    const symbol =
      infoAttr?.symbol ||
      overviewAttr?.symbol ||
      topPool?.attributes?.name?.split('/')[0]?.trim() ||
      `${mint.slice(0, 4)}…`;

    const name = infoAttr?.name || overviewAttr?.name || symbol;
    const imageUrl = infoAttr?.image_url || overviewAttr?.image_url || null;
    const priceUsd =
      toNum(overviewAttr?.price_usd) || toNum(topPool?.attributes?.base_token_price_usd);
    const priceChange24h = toNum(topPool?.attributes?.price_change_percentage?.h24);
    const marketCapUsd =
      toNum(overviewAttr?.market_cap_usd) || toNum(overviewAttr?.fdv_usd);
    const totalLiquidityUsd =
      toNum(overviewAttr?.total_reserve_in_usd) || topPoolLiquidityUsd;
    const volume24hUsd =
      toNum(overviewAttr?.volume_usd?.h24) || toNum(topPool?.attributes?.volume_usd?.h24);

    const report = buildSafetyReport({
      apiMode: getApiMode(),
      mint,
      symbol,
      name,
      imageUrl,
      priceUsd,
      priceChange24h,
      marketCapUsd,
      totalLiquidityUsd,
      topPoolLiquidityUsd,
      topPoolAddress,
      topPoolDex,
      volume24hUsd,
      ageHours,
      holderCount: infoAttr?.holders?.count ?? null,
      top10HolderPct,
      gtScore: infoAttr?.gt_score ?? null,
      verifiedOnMainnet: rpcCheck.verified,
      mintAuthorityEnabled,
      freezeAuthorityEnabled,
      decimals: rpcCheck.decimals,
      buys24h,
      sells24h,
      recentTradeCount,
      recentSellSharePct,
      topHolders,
    });

    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check Solana token safety';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
