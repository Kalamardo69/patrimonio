// ---------------------------------------------------------------------------
// Client-side price service for the static (GitHub Pages) build.
//
// - Crypto: Binance public REST — CORS enabled, works from any origin.
// - FX (USD/EUR): Frankfurter (ECB) — CORS enabled.
// - Stocks/ETFs/Funds: Yahoo Finance has no CORS, so requests go through a
//   chain of public CORS proxies with automatic fallback and cool-down.
// All failures degrade gracefully: quotes simply stop updating and the UI
// keeps the last known values.
// ---------------------------------------------------------------------------

export type LiveQuote = { p: number; pc: number | null; dp: number | null; at: number };

const CRYPTO_INTERVAL = 10_000;
const YAHOO_INTERVAL = 60_000;
const HISTORY_TTL = 6 * 60 * 60 * 1000;

function round(n: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

async function fetchJson<T>(url: string, timeoutMs = 9000): Promise<T | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// ---------------------------------------------------------------------------
// Yahoo through CORS proxies
// ---------------------------------------------------------------------------

const PROXIES: ((url: string) => string)[] = [
  (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
  (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
  (u) => `https://cors.eu.org/${u}`,
  (u) => `https://test.cors.workers.dev/?${u}`,
];

// remember which proxy worked last; failed proxies get a cool-down
let preferredProxy = 0;
const proxyCooldown = new Map<number, number>(); // index -> blocked-until ms

async function fetchYahooJson<T>(path: string, timeoutMs = 9000): Promise<T | null> {
  const target = `https://query1.finance.yahoo.com${path}`;
  const order: number[] = [];
  for (let i = 0; i < PROXIES.length; i++) order.push((preferredProxy + i) % PROXIES.length);
  for (const idx of order) {
    if ((proxyCooldown.get(idx) ?? 0) > Date.now()) continue;
    const data = await fetchJson<T>(PROXIES[idx](target), timeoutMs);
    if (data !== null) {
      preferredProxy = idx;
      proxyCooldown.delete(idx);
      return data;
    }
    // this proxy failed: cool it down for 90 seconds
    proxyCooldown.set(idx, Date.now() + 90_000);
  }
  return null;
}

// ---------------------------------------------------------------------------
// FX (USD per EUR), Frankfurter = ECB daily rates
// ---------------------------------------------------------------------------

let fxCache: { rate: number; at: number } | null = null;

export async function getUsdPerEur(): Promise<number | null> {
  if (fxCache && Date.now() - fxCache.at < 120_000) return fxCache.rate;
  const data = await fetchJson<{ rates?: { EUR?: number } }>("https://api.frankfurter.app/latest?from=USD&to=EUR");
  const eur = data?.rates?.EUR;
  if (typeof eur === "number" && eur > 0) {
    fxCache = { rate: 1 / eur, at: Date.now() };
    return fxCache.rate;
  }
  return fxCache?.rate ?? null;
}

let fxHistoryCache: { at: number; rates: Map<string, number> } | null = null;

/** Daily USD-per-EUR history (1y, ECB via Frankfurter). */
export async function getFxHistory(): Promise<Map<string, number>> {
  if (fxHistoryCache && Date.now() - fxHistoryCache.at < HISTORY_TTL) return fxHistoryCache.rates;
  const start = new Date(Date.now() - 370 * 86_400_000).toISOString().slice(0, 10);
  const end = new Date().toISOString().slice(0, 10);
  const data = await fetchJson<{ rates?: Record<string, { EUR?: number }> }>(
    `https://api.frankfurter.app/${start}..${end}?from=USD&to=EUR`
  );
  const rates = new Map<string, number>();
  if (data?.rates) {
    for (const [date, entry] of Object.entries(data.rates)) {
      const eur = entry?.EUR;
      if (typeof eur === "number" && eur > 0) rates.set(date, 1 / eur);
    }
  }
  if (rates.size > 0) fxHistoryCache = { at: Date.now(), rates };
  return fxHistoryCache?.rates ?? new Map();
}

export function seriesLookup(series: Map<string, number>, date: string): number | null {
  let best: number | null = null;
  let bestDate = "";
  for (const [d, v] of series) {
    if (d <= date && d > bestDate) {
      bestDate = d;
      best = v;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Symbol resolution (add-asset dialog)
// ---------------------------------------------------------------------------

type PairInfo = { pair: string; currency: "EUR" | "USD" };
const pairCache = new Map<string, PairInfo>();

/** Resolve a crypto short symbol (BTC, ETH...) to a tradable Binance pair. */
export async function resolveCryptoSymbol(symbol: string): Promise<PairInfo | null> {
  const sym = symbol.trim().toUpperCase();
  if (pairCache.has(sym)) return pairCache.get(sym)!;
  for (const cur of ["EUR", "USDT"] as const) {
    const pair = sym.endsWith(cur) && cur !== "EUR" ? sym : `${sym}${cur}`;
    const data = await fetchJson<{ symbol?: string }>(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`);
    if (data && data.symbol) {
      // USDT pairs are treated as USD and converted with the EUR/USD rate
      const info: PairInfo = { pair: data.symbol, currency: cur === "EUR" ? "EUR" : "USD" };
      pairCache.set(sym, info);
      return info;
    }
  }
  return null;
}

export type YahooMeta = {
  symbol: string;
  name: string | null;
  currency: "EUR" | "USD";
  price: number | null;
  prevClose: number | null;
};

type YahooChartMeta = {
  chart?: {
    result?: {
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        currency?: string;
        regularMarketPrice?: number;
        previousClose?: number;
        chartPreviousClose?: number;
      };
    }[];
  };
};

/** Validate a Yahoo symbol and return its metadata. */
export async function resolveYahooSymbol(symbol: string): Promise<YahooMeta | null> {
  const data = await fetchYahooJson<YahooChartMeta>(
    `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`
  );
  const meta = data?.chart?.result?.[0]?.meta;
  if (!meta || !meta.currency || typeof meta.regularMarketPrice !== "number") return null;
  return {
    symbol: meta.symbol ?? symbol,
    name: meta.shortName ?? meta.longName ?? null,
    currency: meta.currency === "USD" ? "USD" : "EUR",
    price: meta.regularMarketPrice,
    prevClose:
      typeof meta.previousClose === "number"
        ? meta.previousClose
        : typeof meta.chartPreviousClose === "number"
          ? meta.chartPreviousClose
          : null,
  };
}

export type SearchHit = { symbol: string; name: string; exchange: string | null; type: string | null };

/** Yahoo symbol search for the "add asset" dialog. */
export async function searchYahooSymbols(query: string): Promise<SearchHit[]> {
  if (!query.trim()) return [];
  const data = await fetchYahooJson<{
    quotes?: { symbol?: string; shortname?: string; longname?: string; exchDisp?: string; typeDisp?: string; quoteType?: string }[];
  }>(`/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0`);
  return (data?.quotes ?? [])
    .filter((q) => q.symbol && !q.symbol.includes(".TO") && q.quoteType !== "OPTION")
    .slice(0, 8)
    .map((q) => ({
      symbol: q.symbol!,
      name: q.longname || q.shortname || q.symbol!,
      exchange: q.exchDisp ?? null,
      type: q.typeDisp ?? null,
    }));
}

// ---------------------------------------------------------------------------
// Quote for a single symbol (crypto via Binance, else Yahoo)
// ---------------------------------------------------------------------------

export async function fetchQuote(symbol: string, type: string): Promise<LiveQuote | null> {
  const sym = symbol.trim().toUpperCase();
  if (type === "CRYPTO") {
    const info = pairCache.get(sym) ?? (await resolveCryptoSymbol(sym));
    if (!info) return null;
    const tick = await fetchJson<{ lastPrice: string; prevClosePrice: string; priceChangePercent: string }>(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${info.pair}`
    );
    if (!tick) return null;
    const price = Number(tick.lastPrice);
    const prev = Number(tick.prevClosePrice);
    const pct = Number(tick.priceChangePercent);
    if (!Number.isFinite(price) || price <= 0) return null;
    if (info.currency === "EUR") {
      return { p: round(price), pc: Number.isFinite(prev) && prev > 0 ? round(prev) : null, dp: Number.isFinite(pct) ? round(pct, 3) : null, at: Date.now() };
    }
    const fx = await getUsdPerEur();
    if (!fx) return null;
    const eur = price / fx;
    const prevEur = Number.isFinite(prev) ? prev / fx : null;
    return {
      p: round(eur),
      pc: prevEur && prevEur > 0 ? round(prevEur) : null,
      dp: prevEur && prevEur > 0 ? round(((eur - prevEur) / prevEur) * 100, 3) : null,
      at: Date.now(),
    };
  }
  // Yahoo symbols
  const meta = await resolveYahooSymbol(sym);
  if (!meta || meta.price === null) return null;
  let eur = meta.price;
  let prevEur = meta.prevClose;
  if (meta.currency === "USD") {
    const fx = await getUsdPerEur();
    if (!fx) return null;
    eur = meta.price / fx;
    prevEur = meta.prevClose !== null ? meta.prevClose / fx : null;
  }
  return {
    p: round(eur),
    pc: prevEur && prevEur > 0 ? round(prevEur) : null,
    dp: prevEur && prevEur > 0 ? round(((eur - prevEur) / prevEur) * 100, 3) : null,
    at: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Polling engine: crypto every 10s, Yahoo symbols every 60s
// ---------------------------------------------------------------------------

type SymbolRow = { symbol: string; type: string; currency: "EUR" | "USD" };

export type QuoteListener = (quotes: Record<string, LiveQuote>, version: number) => void;

class PricePoller {
  private quotes = new Map<string, LiveQuote>();
  private version = 0;
  private listeners = new Set<QuoteListener>();
  private cryptoTimer: ReturnType<typeof setTimeout> | null = null;
  private yahooTimer: ReturnType<typeof setTimeout> | null = null;
  private wanted = new Map<string, SymbolRow>(); // symbol -> row
  private lastCryptoOk = 0;
  private lastYahooOk = 0;
  private running = false;

  get lastUpdate(): number {
    return Math.max(this.lastCryptoOk, this.lastYahooOk);
  }

  getQuote(symbol: string): LiveQuote | null {
    return this.quotes.get(symbol) ?? null;
  }

  /** Push a one-shot quote (e.g. just-resolved new asset) so the UI prices instantly. */
  inject(symbol: string, quote: LiveQuote): void {
    this.quotes.set(symbol, quote);
    this.notify();
  }

  want(rows: SymbolRow[]): void {
    this.wanted = new Map(rows.map((r) => [r.symbol, r]));
    this.ensure();
  }

  subscribe(cb: QuoteListener): () => void {
    this.listeners.add(cb);
    this.ensure();
    cb(this.snapshot(), this.version);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private snapshot(): Record<string, LiveQuote> {
    const out: Record<string, LiveQuote> = {};
    for (const [k, v] of this.quotes) out[k] = v;
    return out;
  }

  private notify(): void {
    this.version += 1;
    const snap = this.snapshot();
    for (const cb of this.listeners) {
      try {
        cb(snap, this.version);
      } catch {
        /* ignore */
      }
    }
  }

  private ensure(): void {
    if (this.running) return;
    this.running = true;
    void this.cycleCrypto();
    void this.cycleYahoo();
  }

  stop(): void {
    this.running = false;
    if (this.cryptoTimer) clearTimeout(this.cryptoTimer);
    if (this.yahooTimer) clearTimeout(this.yahooTimer);
    this.cryptoTimer = null;
    this.yahooTimer = null;
  }

  private async cycleCrypto(): Promise<void> {
    if (!this.running) return;
    try {
      const cryptos = [...this.wanted.values()].filter((r) => r.type === "CRYPTO");
      if (cryptos.length > 0) {
        const pairs: string[] = [];
        const symbolToPair = new Map<string, PairInfo>();
        for (const { symbol } of cryptos) {
          const cached = pairCache.get(symbol);
          if (cached) {
            pairs.push(cached.pair);
            symbolToPair.set(symbol, cached);
            continue;
          }
          const resolved = await resolveCryptoSymbol(symbol);
          if (resolved) {
            pairs.push(resolved.pair);
            symbolToPair.set(symbol, resolved);
          }
        }
        if (pairs.length > 0) {
          const query = encodeURIComponent(JSON.stringify(pairs));
          const data = await fetchJson<
            { symbol: string; lastPrice: string; prevClosePrice: string; priceChangePercent: string }[]
          >(`https://api.binance.com/api/v3/ticker/24hr?symbols=${query}`);
          if (Array.isArray(data) && data.length > 0) {
            const byPair = new Map(data.map((dd) => [dd.symbol, dd]));
            const fx = [...symbolToPair.values()].some((i) => i.currency !== "EUR") ? await getUsdPerEur() : null;
            for (const [symbol, info] of symbolToPair) {
              const tick = byPair.get(info.pair);
              if (!tick) continue;
              const price = Number(tick.lastPrice);
              const prev = Number(tick.prevClosePrice);
              const pct = Number(tick.priceChangePercent);
              if (!Number.isFinite(price) || price <= 0) continue;
              let eur = price;
              let prevEur: number | null = Number.isFinite(prev) ? prev : null;
              if (info.currency !== "EUR") {
                if (!fx) continue;
                eur = price / fx;
                prevEur = Number.isFinite(prev) ? prev / fx : null;
              }
              this.quotes.set(symbol, {
                p: round(eur),
                pc: prevEur && prevEur > 0 ? round(prevEur) : null,
                dp: Number.isFinite(pct) ? round(pct, 3) : null,
                at: Date.now(),
              });
            }
            this.lastCryptoOk = Date.now();
          }
        }
      }
    } finally {
      this.notify();
      this.cryptoTimer = setTimeout(() => void this.cycleCrypto(), CRYPTO_INTERVAL);
    }
  }

  private async cycleYahoo(): Promise<void> {
    if (!this.running) return;
    try {
      const rows = [...this.wanted.values()].filter(
        (r) => r.type !== "CRYPTO" && r.type !== "LOAN" && r.type !== "REAL_ESTATE" && r.type !== "CASH"
      );
      if (rows.length > 0) {
        await getUsdPerEur(); // prime FX cache
        let anySuccess = false;
        for (const row of rows) {
          const meta = await fetchYahooJson<YahooChartMeta>(
            `/v8/finance/chart/${encodeURIComponent(row.symbol)}?range=1d&interval=5m`
          );
          const m = meta?.chart?.result?.[0]?.meta;
          const price = m?.regularMarketPrice;
          if (!m || typeof price !== "number" || !Number.isFinite(price) || price <= 0) continue;
          const prev = typeof m.previousClose === "number" ? m.previousClose : (typeof m.chartPreviousClose === "number" ? m.chartPreviousClose : null);
          const isUsd = m.currency === "USD";
          let eur = price;
          let prevEur: number | null = null;
          if (isUsd) {
            const fx = await getUsdPerEur();
            if (!fx) continue;
            eur = price / fx;
            prevEur = typeof prev === "number" ? prev / fx : null;
          } else {
            prevEur = typeof prev === "number" ? prev : null;
          }
          anySuccess = true;
          this.quotes.set(row.symbol, {
            p: round(eur),
            pc: prevEur && prevEur > 0 ? round(prevEur) : null,
            dp: prevEur && prevEur > 0 ? round(((eur - prevEur) / prevEur) * 100, 3) : null,
            at: Date.now(),
          });
        }
        if (anySuccess) this.lastYahooOk = Date.now();
      }
    } finally {
      this.notify();
      this.yahooTimer = setTimeout(() => void this.cycleYahoo(), YAHOO_INTERVAL);
    }
  }
}

const g = globalThis as unknown as { __pagesPricePoller?: PricePoller };
export const poller: PricePoller = (g.__pagesPricePoller ??= new PricePoller());

/** True if any quote was received recently (for the "connected" indicator). */
export function feedsHealthy(): boolean {
  const last = Math.max(poller.lastUpdate, 0);
  if (last === 0) return false;
  return Date.now() - last < 5 * 60_000;
}

// ---------------------------------------------------------------------------
// Daily history (1y, EUR) for performance charts
// ---------------------------------------------------------------------------

const historyCache = new Map<string, { at: number; series: Map<string, number> }>();

export async function getDailyHistory(asset: {
  symbol: string | null;
  type: string;
  currency?: string | null;
}): Promise<Map<string, number>> {
  if (!asset.symbol) return new Map();
  const key = `${asset.type}:${asset.symbol}`;
  const cached = historyCache.get(key);
  if (cached && Date.now() - cached.at < HISTORY_TTL) return cached.series;

  const series = new Map<string, number>();
  const today = new Date().toISOString().slice(0, 10);

  if (asset.type === "CRYPTO") {
    const info = pairCache.get(asset.symbol) ?? (await resolveCryptoSymbol(asset.symbol));
    if (info) {
      const klines = await fetchJson<(string | number)[][]>(
        `https://api.binance.com/api/v3/klines?symbol=${info.pair}&interval=1d&limit=370`
      );
      const needsFx = info.currency !== "EUR";
      const fx = needsFx ? await getFxHistory() : null;
      for (const k of klines ?? []) {
        const date = new Date(Number(k[0])).toISOString().slice(0, 10);
        const close = Number(k[4]);
        if (!Number.isFinite(close)) continue;
        let eur = close;
        if (needsFx) {
          const rate = seriesLookup(fx ?? new Map(), date) ?? (await getUsdPerEur());
          if (!rate) continue;
          eur = close / rate;
        }
        series.set(date, round(eur));
      }
    }
  } else if (["STOCK", "ETF", "FUND"].includes(asset.type)) {
    const data = await fetchYahooJson<{
      chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
    }>(`/v8/finance/chart/${encodeURIComponent(asset.symbol)}?range=1y&interval=1d`);
    const result = data?.chart?.result?.[0];
    const stamps = result?.timestamp ?? [];
    const closes = result?.indicators?.quote?.[0]?.close ?? [];
    const isUsd = (asset.currency ?? "EUR") === "USD";
    const fx = isUsd ? await getFxHistory() : null;
    for (let i = 0; i < stamps.length; i++) {
      const date = new Date(stamps[i] * 1000).toISOString().slice(0, 10);
      const close = closes[i];
      if (typeof close !== "number" || !Number.isFinite(close)) continue;
      let eur = close;
      if (isUsd) {
        const rate = seriesLookup(fx ?? new Map(), date) ?? (await getUsdPerEur());
        if (!rate) continue;
        eur = close / rate;
      }
      series.set(date, round(eur));
    }
  }

  // freshest point = current live quote
  const live = poller.getQuote(asset.symbol);
  if (live) series.set(today, live.p);

  if (series.size > 0) historyCache.set(key, { at: Date.now(), series });
  return series;
}
