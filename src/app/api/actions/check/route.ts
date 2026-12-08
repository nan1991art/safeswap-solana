import { NextRequest, NextResponse } from 'next/server';

const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding',
  'X-Action-Version': '2.1.3',
  'X-Blockchain-Ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
};

export async function GET(request: NextRequest) {
  const mint =
    request.nextUrl.searchParams.get('mint')?.trim() ||
    'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  const origin = request.nextUrl.origin;

  return NextResponse.json(
    {
      type: 'action',
      icon: `${origin}/favicon.ico`,
      title: 'SafeSwap — Solana Pre-Swap Safety Check',
      description:
        'Plain-English safety verdict powered by CoinGecko Onchain API & Solana Mainnet RPC. Check mint/freeze authority, real liquidity, pool age, and holder concentration before buying.',
      label: 'Check Token Safety',
      links: {
        actions: [
          {
            type: 'external-link',
            label: 'Open Full Plain-English Safety Card',
            href: `${origin}/?mint=${encodeURIComponent(mint)}`,
          },
          {
            type: 'external-link',
            label: 'Swap Safely on Jupiter',
            href: `https://jup.ag/swap/USDC-${encodeURIComponent(mint)}`,
          },
        ],
      },
    },
    { headers: ACTION_HEADERS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
}
