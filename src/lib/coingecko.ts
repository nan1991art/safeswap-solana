/**
 * Server-side CoinGecko Onchain API client for SafeSwap.
 * Keeps COINGECKO_API_KEY strictly server-side with TTL caching.
 */

export type ApiMode = 'pro' | 'demo' | 'public';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

export function getApiMode(): ApiMode {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) return 'public';
  const tier = (process.env.COINGECKO_API_TIER || 'pro').toLowerCase();
  return tier === 'demo' ? 'demo' : 'pro';
}

function getHeaders(mode: ApiMode, isPublicFallback = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'SafeSwap-Solana-LongTail/1.0',
  };

  if (!isPublicFallback) {
    const key = process.env.COINGECKO_API_KEY?.trim();
    if (key) {
      if (mode === 'pro') headers['x-cg-pro-api-key'] = key;
      else if (mode === 'demo') headers['x-cg-demo-api-key'] = key;
    }
  }
  return headers;
}

async function cachedFetch<T>(
  cacheKey: string,
  url: string,
  headers: Record<string, string>,
  ttlSeconds: number
): Promise<T> {
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch(url, {
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} from ${url}: ${body.slice(0, 180)}`);
    }

    const data = (await res.json()) as T;
    cache.set(cacheKey, { data, expiresAt: now + ttlSeconds * 1000 });
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchOnchain<T>(path: string, ttlSeconds = 60): Promise<T> {
  const mode = getApiMode();
  if (mode === 'pro') {
    const url = `https://pro-api.coingecko.com/api/v3/onchain${path}`;
    return cachedFetch<T>(`onchain:pro:${path}`, url, getHeaders('pro'), ttlSeconds);
  }
  const url = `https://api.geckoterminal.com/api/v2${path}`;
  return cachedFetch<T>(`onchain:pub:${path}`, url, getHeaders(mode, true), ttlSeconds);
}

export interface RawTokenInfoResponse {
  data?: {
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      gt_score?: number | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
      holders?: {
        count?: number | null;
        distribution_percentage?: {
          top_10?: string | null;
          '11_20'?: string | null;
          '21_40'?: string | null;
          rest?: string | null;
        } | null;
      } | null;
    };
  };
}

export interface RawTokenOverviewResponse {
  data?: {
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
    };
  };
}

export interface RawPoolItem {
  id: string;
  attributes: {
    name?: string | null;
    address?: string | null;
    pool_created_at?: string | null;
    base_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    price_change_percentage?: { h1?: string | null; h24?: string | null } | null;
    volume_usd?: { h24?: string | null } | null;
    transactions?: {
      h24?: { buys?: number; sells?: number; buyers?: number; sellers?: number };
    } | null;
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
  };
}

export interface RawPoolsResponse {
  data: RawPoolItem[];
}

export interface RawTopHoldersResponse {
  data?: {
    attributes?: {
      holders?: {
        rank: number;
        address: string;
        label?: string | null;
        amount?: string;
        percentage?: string;
        value?: string;
      }[];
    };
  };
}

export interface RawTradesResponse {
  data?: {
    attributes?: {
      kind?: 'buy' | 'sell';
      volume_in_usd?: string;
      block_timestamp?: string;
      tx_hash?: string;
    };
  }[];
}
