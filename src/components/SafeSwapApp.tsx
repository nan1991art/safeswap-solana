'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { SafetyReport } from '@/lib/safety';
import { fmtUsdPlain } from '@/lib/safety';

const QUICK_TOKENS = [
  { label: 'JUP (Jupiter)', query: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'NVDAx (NVIDIA Stock)', query: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh' },
  { label: 'BONK', query: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'WIF', query: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
];

const SPEND_OPTIONS = [50, 100, 500, 1000, 5000];

interface PhantomProvider {
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
}

declare global {
  interface Window {
    solana?: PhantomProvider;
  }
}

export default function SafeSwapApp() {
  const [query, setQuery] = useState('');
  const [report, setReport] = useState<SafetyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [spendUsd, setSpendUsd] = useState<number>(100);
  const [showDetails, setShowDetails] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);

  const runCheck = useCallback(async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/check?q=${encodeURIComponent(clean)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Check failed (${res.status})`);
      const typed = data as SafetyReport;
      setReport(typed);
      setQuery(typed.token.symbol || clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check token right now');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const mintParam = urlParams.get('mint') || urlParams.get('q');
    runCheck(mintParam || QUICK_TOKENS[0].query);
  }, [runCheck]);

  const connectWallet = async () => {
    if (typeof window === 'undefined' || !window.solana) {
      setError('No Solana wallet extension detected (Phantom or Solflare). You can still check any token freely without connecting!');
      return;
    }
    try {
      const resp = await window.solana.connect();
      setConnectedWallet(resp.publicKey.toString());
    } catch {
      // user cancelled
    }
  };

  const copyShareLink = async () => {
    if (!report) return;
    const shareUrl = `${window.location.origin}/?mint=${encodeURIComponent(report.token.mint)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const verdictTone =
    report?.verdict === 'LOOKS_SAFE'
      ? 'safe'
      : report?.verdict === 'CAUTION'
      ? 'warn'
      : 'danger';

  // Plain-English spend impact estimator
  const liq = Math.max(1, report?.token.topPoolLiquidityUsd || 1);
  const impactPct = (spendUsd / (0.5 * liq + spendUsd)) * 100;
  const spendTone = impactPct < 0.5 ? 'pass' : impactPct < 3 ? 'warn' : 'danger';
  const spendAdvice =
    spendTone === 'pass'
      ? `Spending $${spendUsd.toLocaleString()} should go through smoothly with almost zero price impact (~${impactPct.toFixed(2)}%).`
      : spendTone === 'warn'
      ? `Heads up: Spending $${spendUsd.toLocaleString()} could nudge the price by ~${impactPct.toFixed(1)}%. Consider splitting into smaller buys.`
      : `Careful! Spending $${spendUsd.toLocaleString()} in a pool with only ${fmtUsdPlain(liq)} could move the price by ~${impactPct.toFixed(1)}% against you immediately.`;

  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <div className="logo-wrap">
            <span className="logo-icon">
              <Shield size={17} />
            </span>
            <span className="logo-text">SafeSwap</span>
          </div>

          <div className="nav-right">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noopener noreferrer"
              className="cg-pill"
              id="cg-attribution-nav"
            >
              Data by Coingecko API
              <ExternalLink size={12} />
            </a>
            <button
              type="button"
              className="chip-btn"
              onClick={connectWallet}
              id="connect-wallet-btn"
            >
              <Wallet size={14} />
              {connectedWallet
                ? `${connectedWallet.slice(0, 4)}…${connectedWallet.slice(-4)}`
                : 'Connect Wallet'}
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <section className="hero">
          <h1>Check any Solana token before you buy.</h1>
          <p>
            Paste a token address or type a name to get a plain-English safety report — no crypto
            jargon, no ten-tab dashboards.
          </p>
        </section>

        <form
          className="search-shell"
          onSubmit={(e) => {
            e.preventDefault();
            runCheck(query);
          }}
        >
          <Search size={18} style={{ marginLeft: 10, color: 'var(--ink-muted)', flexShrink: 0 }} />
          <input
            id="token-search-input"
            type="text"
            className="search-input"
            placeholder="Paste a Solana token address or type JUP, BONK, NVDAx…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="submit"
            className="search-btn"
            id="check-safety-btn"
            disabled={loading || !query.trim()}
          >
            {loading ? 'Checking…' : 'Check Safety'}
          </button>
        </form>

        <div className="quick-row">
          <span className="quick-label">Try one:</span>
          {QUICK_TOKENS.map((t) => (
            <button
              key={t.query}
              type="button"
              className="chip-btn"
              onClick={() => runCheck(t.query)}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            id="check-random-new-btn"
            className="chip-btn danger-chip"
            onClick={() => runCheck('random_new')}
          >
            <Sparkles size={13} />
            Test a Brand-New Launch
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {loading && !report ? (
          <div className="loading-card">
            Checking live Solana Mainnet authorities, pool liquidity, and holder safety via
            CoinGecko API…
          </div>
        ) : null}

        {report && (
          <>
            <article className="report-card" id="safety-verdict-card">
              <div className={`verdict-banner ${verdictTone}`}>
                <div>
                  <div className="token-identity">
                    {report.token.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={report.token.imageUrl}
                        alt={report.token.name}
                        className="token-avatar"
                      />
                    ) : (
                      <span className="token-avatar-fallback">
                        {report.token.symbol.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                        {report.token.name}{' '}
                        <span className="mono" style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>
                          {report.token.symbol}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        {report.token.mint.slice(0, 8)}…{report.token.mint.slice(-6)}
                      </div>
                    </div>
                  </div>

                  <h2 className={`verdict-title ${verdictTone}`}>
                    {verdictTone === 'safe' ? (
                      <CheckCircle2 size={24} />
                    ) : verdictTone === 'warn' ? (
                      <AlertTriangle size={24} />
                    ) : (
                      <ShieldAlert size={24} />
                    )}
                    {report.verdictTitle}
                  </h2>
                  <p className="verdict-summary">{report.verdictSummary}</p>
                </div>

                <div className="score-box">
                  <div
                    className="score-num mono"
                    style={{
                      color:
                        verdictTone === 'safe'
                          ? 'var(--safe)'
                          : verdictTone === 'warn'
                          ? 'var(--warn)'
                          : 'var(--danger)',
                    }}
                  >
                    {report.safetyScore}
                    <span style={{ fontSize: '0.9rem', color: 'var(--ink-muted)' }}>/100</span>
                  </div>
                  <div className="score-label">Safety Score</div>
                </div>
              </div>

              <div className="mini-stats">
                <div className="mini-stat">
                  <div className="mini-stat-label">Live Price</div>
                  <div className="mini-stat-val mono">{fmtUsdPlain(report.token.priceUsd)}</div>
                </div>
                <div className="mini-stat">
                  <div className="mini-stat-label">Top Pool Cash</div>
                  <div className="mini-stat-val mono">
                    {fmtUsdPlain(report.token.topPoolLiquidityUsd)}
                  </div>
                </div>
                <div className="mini-stat">
                  <div className="mini-stat-label">Token Age</div>
                  <div className="mini-stat-val">{report.token.ageLabel}</div>
                </div>
                <div className="mini-stat">
                  <div className="mini-stat-label">24h Volume</div>
                  <div className="mini-stat-val mono">{fmtUsdPlain(report.token.volume24hUsd)}</div>
                </div>
              </div>

              <div className="checklist">
                {report.checks.map((item) => (
                  <div key={item.id} className="check-row">
                    <span className={`check-icon ${item.status}`}>
                      {item.status === 'pass' ? (
                        <CheckCircle2 size={17} />
                      ) : item.status === 'warn' ? (
                        <AlertTriangle size={16} />
                      ) : (
                        <ShieldAlert size={16} />
                      )}
                    </span>
                    <div className="check-body">
                      <div className="check-top">
                        <span className="check-question">{item.question}</span>
                        <span className={`metric-pill mono ${item.status}`}>
                          {item.metricLabel}
                        </span>
                      </div>
                      <div className="check-headline">{item.headline}</div>
                      <p className="check-explain">{item.plainExplanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            {/* Plain-English Spend Impact & Action Bar */}
            <section className="spend-card">
              <div className="spend-head">
                <h3 className="spend-title">How much are you thinking of spending?</h3>
                <div className="amount-chips">
                  {SPEND_OPTIONS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className={`amt-btn mono ${spendUsd === amt ? 'active' : ''}`}
                      onClick={() => setSpendUsd(amt)}
                    >
                      ${amt.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`spend-verdict ${spendTone}`}>{spendAdvice}</div>

              <div className="action-row">
                <a
                  href={`https://jup.ag/swap/USDC-${report.token.mint}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-safe"
                  id="swap-jupiter-btn"
                >
                  Swap {report.token.symbol} on Jupiter <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  className="btn"
                  onClick={copyShareLink}
                  id="copy-share-btn"
                >
                  {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                  {copiedLink ? 'Safety Link Copied!' : 'Share Safety Report'}
                </button>
                <a
                  href={`https://solscan.io/token/${report.token.mint}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                >
                  View on Solscan <ExternalLink size={14} />
                </a>
              </div>
            </section>

            {/* Collapsible Raw Onchain Details for Power Users & Judges */}
            <section className="details-card">
              <button
                type="button"
                className="details-toggle"
                id="toggle-details-btn"
                onClick={() => setShowDetails((prev) => !prev)}
              >
                <span>
                  See raw onchain proof (Solana Mainnet RPC, Top Holders &amp; Blink Endpoint)
                </span>
                {showDetails ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {showDetails && (
                <div style={{ marginTop: 14, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                  <div className="mono" style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
                    <div>
                      <strong>Solana Mainnet RPC Check:</strong>{' '}
                      {report.onchainRpc.verifiedOnMainnet ? 'Live Verified' : 'Fallback'} · Mint
                      Authority:{' '}
                      {report.onchainRpc.mintAuthorityEnabled === null
                        ? 'Unknown'
                        : report.onchainRpc.mintAuthorityEnabled
                        ? 'ENABLED'
                        : 'REVOKED'}{' '}
                      · Freeze Authority:{' '}
                      {report.onchainRpc.freezeAuthorityEnabled === null
                        ? 'Unknown'
                        : report.onchainRpc.freezeAuthorityEnabled
                        ? 'ENABLED'
                        : 'REVOKED'}
                    </div>
                    <div>
                      <strong>Solana Action / Blink API:</strong>{' '}
                      <code>/api/actions/check?mint={report.token.mint}</code>
                    </div>
                    <div>
                      <strong>Data Mode:</strong> {report.apiMode.toUpperCase()} API ·{' '}
                      {report.orderflow.recentTradeCount} recent trades checked
                    </div>
                  </div>

                  {report.topHolders.length > 0 && (
                    <table className="holders-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Solana Wallet</th>
                          <th style={{ textAlign: 'right' }}>Share</th>
                          <th style={{ textAlign: 'right' }}>Est. Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.topHolders.map((h) => (
                          <tr key={h.address}>
                            <td className="mono">{h.rank}</td>
                            <td className="mono">
                              <a
                                href={`https://solscan.io/account/${h.address}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: 'var(--safe)' }}
                              >
                                {h.address.slice(0, 8)}…{h.address.slice(-6)}
                              </a>
                              {h.label ? ` (${h.label})` : ''}
                            </td>
                            <td className="mono" style={{ textAlign: 'right' }}>
                              {h.percentage.toFixed(2)}%
                            </td>
                            <td className="mono" style={{ textAlign: 'right' }}>
                              {fmtUsdPlain(h.valueUsd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        <footer className="footer">
          <div>
            <strong>SafeSwap</strong> — Plain-English pre-swap checks for Solana. Not financial
            advice.
          </div>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontWeight: 600, color: 'var(--ink)' }}
            id="cg-attribution-footer"
          >
            Data by Coingecko API ↗
          </a>
        </footer>
      </main>
    </>
  );
}
