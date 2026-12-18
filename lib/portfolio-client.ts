// ---------------------------------------------------------------------------
// Portfolio math for the static build — pure functions, no server.
// Ported 1:1 from the original server-side lib/portfolio.ts so charts and
// totals match the full-stack version exactly.
// ---------------------------------------------------------------------------

import type { LocalAsset, LocalTx } from "@/lib/store";
import type { LiveQuote } from "@/lib/prices-client";
import { seriesLookup } from "@/lib/prices-client";
import type { AssetType } from "@/lib/validation";

export type AssetState = {
  id: string;
  type: AssetType;
  name: string;
  symbol: string | null;
  note: string | null;
  quantity: number;
  avgCost: number;
  manualPrice: number | null;
  price: number | null; // effective unit price in EUR (null for loans)
  value: number; // EUR, negative for loans
  invested: number; // EUR cost basis
  unrealized: number;
  unrealizedPct: number | null;
  dayChange: number | null; // EUR vs previous close
  dayPct: number | null;
  realized: number; // realized gains from sells
  income: number; // dividends, rent, interest received
  isLive: boolean; // price comes from a live feed
  lastPriceUpdate: string | null; // ISO
};

const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Transaction replay: the single source of truth for asset state
// ---------------------------------------------------------------------------

/** Realized gain per transaction id across the whole portfolio (SELL rows). */
export function getRealizedMap(assets: LocalAsset[], transactions: LocalTx[]): Map<string, number> {
  const out = new Map<string, number>();
  const txsByAsset = new Map<string, LocalTx[]>();
  for (const t of transactions) {
    const arr = txsByAsset.get(t.assetId) ?? [];
    arr.push(t);
    txsByAsset.set(t.assetId, arr);
  }
  for (const asset of assets) {
    const txs = (txsByAsset.get(asset.id) ?? []).sort((a, b) => a.date.localeCompare(b.date));
    for (const [txId, realized] of replayAsset(asset, txs).realizedByTx) out.set(txId, realized);
  }
  return out;
}

export type ReplayResult = {
  quantity: number;
  avgCost: number;
  manualPrice: number | null;
  realizedByTx: Map<string, number>;
};

/** Replay all transactions of an asset on top of its creation snapshot. */
export function replayAsset(asset: LocalAsset, txs: LocalTx[]): ReplayResult {
  let qty = asset.initQuantity;
  let basis = asset.initQuantity * asset.initAvgCost;
  let manual = asset.initManualPrice;
  const realizedByTx = new Map<string, number>();
  for (const t of txs) {
    switch (t.kind) {
      case "BUY": {
        const q = t.quantity ?? 0;
        const p = t.unitPrice ?? 0;
        qty += q;
        basis += q * p + t.fees;
        break;
      }
      case "SELL": {
        const q = Math.min(t.quantity ?? 0, qty);
        const p = t.unitPrice ?? 0;
        const avg = qty > EPS ? basis / qty : 0;
        const realized = q * (p - avg) - t.fees;
        realizedByTx.set(t.id, realized);
        qty -= q;
        basis -= q * avg;
        if (qty <= EPS) {
          qty = 0;
          basis = 0;
        }
        break;
      }
      case "VALUATION": {
        if (t.amount > 0) manual = qty > EPS ? t.amount / qty : t.amount;
        break;
      }
      case "PAYMENT": {
        const principal = Math.max(t.amount - (t.interest ?? 0), 0);
        qty = Math.max(qty - principal, 0);
        break;
      }
      case "INCOME":
        break;
    }
  }
  return {
    quantity: qty,
    avgCost: qty > EPS ? basis / qty : 0,
    manualPrice: manual,
    realizedByTx,
  };
}

/** Effective unit price in EUR for an asset, or null for loans. */
export function effectivePrice(
  asset: LocalAsset,
  replay: { qty: number; avg: number; manual: number | null },
  quotes: Record<string, LiveQuote>
): number | null {
  if (asset.type === "CASH") return 1;
  if (asset.type === "LOAN") return null;
  const quote = asset.symbol ? (quotes[asset.symbol] ?? null) : null;
  if (quote) return quote.p;
  if (asset.type === "REAL_ESTATE" || !asset.symbol) return replay.manual;
  // market asset without a live quote right now: last valuation, else cost basis
  return replay.manual ?? (replay.avg > 0 ? replay.avg : null);
}

export function computeAssetStates(assets: LocalAsset[], transactions: LocalTx[], quotes: Record<string, LiveQuote>): AssetState[] {
  const txsByAsset = new Map<string, LocalTx[]>();
  for (const t of transactions) {
    const arr = txsByAsset.get(t.assetId) ?? [];
    arr.push(t);
    txsByAsset.set(t.assetId, arr);
  }
  return assets.map((asset) => {
    const assetTxs = (txsByAsset.get(asset.id) ?? []).sort((a, b) => a.date.localeCompare(b.date));
    const replay = replayAsset(asset, assetTxs);
    const realizedByTx = replay.realizedByTx;
    let realized = 0;
    let income = 0;
    for (const t of assetTxs) {
      if (t.kind === "SELL") {
        const r = realizedByTx.get(t.id);
        if (r !== undefined) realized += r;
        else if (t.realized !== null) realized += t.realized;
      }
      if (t.kind === "INCOME") income += t.amount;
    }
    const quote = asset.symbol ? (quotes[asset.symbol] ?? null) : null;
    const price = effectivePrice(asset, { qty: replay.quantity, avg: replay.avgCost, manual: replay.manualPrice }, quotes);
    const live = Boolean(quote);
    let value = 0;
    let invested = 0;
    let dayChange: number | null = null;
    let dayPct: number | null = null;
    if (asset.type === "LOAN") {
      value = -replay.quantity;
      invested = 0;
    } else if (price !== null) {
      value = replay.quantity * price;
      invested = replay.quantity * replay.avgCost;
      if (quote && quote.pc && quote.pc > 0) {
        dayChange = (quote.p - quote.pc) * replay.quantity;
        dayPct = ((quote.p - quote.pc) / quote.pc) * 100;
      }
    }
    const unrealized = asset.type === "LOAN" ? 0 : value - invested;
    return {
      id: asset.id,
      type: asset.type,
      name: asset.name,
      symbol: asset.symbol,
      note: asset.note,
      quantity: replay.quantity,
      avgCost: replay.avgCost,
      manualPrice: replay.manualPrice,
      price,
      value,
      invested,
      unrealized,
      unrealizedPct: invested > EPS ? (unrealized / invested) * 100 : null,
      dayChange,
      dayPct,
      realized,
      income,
      isLive: live,
      lastPriceUpdate: quote ? new Date(quote.at).toISOString() : null,
    };
  });
}

export type AllocationSlice = { type: AssetType; value: number; pct: number | null };

export type PortfolioSummary = {
  netWorth: number;
  marketValue: number; // invested assets only
  cash: number;
  debt: number; // remaining loan principal (positive)
  invested: number;
  dayPnl: number;
  totalPnl: number; // unrealized + realized + income
  totalPnlPct: number | null;
  allocation: AllocationSlice[];
  assets: AssetState[];
};

export function getPortfolioSummary(assets: LocalAsset[], transactions: LocalTx[], quotes: Record<string, LiveQuote>): PortfolioSummary {
  const states = computeAssetStates(assets, transactions, quotes);
  let marketValue = 0;
  let cash = 0;
  let debt = 0;
  let dayPnl = 0;
  let totalPnl = 0;
  const byType = new Map<AssetType, number>();
  for (const s of states) {
    if (s.type === "CASH") {
      cash += s.value;
    } else if (s.type === "LOAN") {
      debt += -s.value;
    } else {
      marketValue += s.value;
      dayPnl += s.dayChange ?? 0;
      totalPnl += s.unrealized + s.realized + s.income;
      byType.set(s.type, (byType.get(s.type) ?? 0) + s.value);
    }
  }
  const invested = states
    .filter((s) => s.type !== "LOAN" && s.type !== "CASH")
    .reduce((acc, s) => acc + s.invested, 0);
  const totalPositive = byType.size > 0 ? [...byType.values()].reduce((a, b) => a + b, 0) : 0;
  const allocation: AllocationSlice[] = [...byType.entries()]
    .map(([type, value]) => ({
      type,
      value,
      pct: totalPositive > 0 ? (value / totalPositive) * 100 : null,
    }))
    .sort((a, b) => b.value - a.value);
  return {
    netWorth: marketValue + cash - debt,
    marketValue,
    cash,
    debt,
    invested,
    dayPnl,
    totalPnl,
    totalPnlPct: invested > EPS ? (totalPnl / invested) * 100 : null,
    allocation,
    assets: states,
  };
}

// ---------------------------------------------------------------------------
// Portfolio history (daily), the performance chart
// ---------------------------------------------------------------------------

export type HistoryPoint = { date: string; value: number; invested: number };

type Step = { date: string; qty: number; cost: number }; // cost = qty*avgCost at that moment

function buildSteps(asset: LocalAsset, txs: LocalTx[]): Step[] {
  let qty = asset.initQuantity;
  let basis = asset.initQuantity * asset.initAvgCost;
  const steps: Step[] = [];
  const push = (date: string) => steps.push({ date: date.slice(0, 10), qty, cost: qty > EPS ? basis / qty : 0 });
  push(asset.createdAt);
  for (const t of txs) {
    switch (t.kind) {
      case "BUY": {
        const q = t.quantity ?? 0;
        qty += q;
        basis += q * (t.unitPrice ?? 0) + t.fees;
        break;
      }
      case "SELL": {
        const q = Math.min(t.quantity ?? 0, qty);
        const avg = qty > EPS ? basis / qty : 0;
        qty -= q;
        basis -= q * avg;
        if (qty <= EPS) {
          qty = 0;
          basis = 0;
        }
        break;
      }
      case "PAYMENT": {
        const principal = Math.max(t.amount - (t.interest ?? 0), 0);
        qty = Math.max(qty - principal, 0);
        break;
      }
      default:
        break;
    }
    push(t.date);
  }
  return steps;
}

function qtyAt(steps: Step[], date: string): { qty: number; cost: number } {
  let cur = { qty: 0, cost: 0 };
  for (const s of steps) {
    if (s.date <= date) cur = { qty: s.qty, cost: s.cost };
    else break;
  }
  return cur;
}

/** Total value of a manual asset (real estate, fund without feed) at date D. */
function manualValueAt(asset: LocalAsset, txs: LocalTx[], date: string, qtyAtDate: { qty: number; cost: number }): number {
  let value = qtyAtDate.qty * qtyAtDate.cost; // purchase cost basis
  for (const t of txs) {
    if (t.kind === "VALUATION" && t.date.slice(0, 10) <= date && t.amount > 0) {
      value = t.amount;
    }
  }
  return value;
}

export async function getPortfolioHistory(
  assets: LocalAsset[],
  transactions: LocalTx[],
  quotes: Record<string, LiveQuote>,
  days: number
): Promise<HistoryPoint[]> {
  const txsByAsset = new Map<string, LocalTx[]>();
  for (const t of transactions) {
    const arr = txsByAsset.get(t.assetId) ?? [];
    arr.push(t);
    txsByAsset.set(t.assetId, arr);
  }
  for (const [id, arr] of txsByAsset) arr.sort((a, b) => a.date.localeCompare(b.date));

  // load 1y daily price series for live assets (fetch happens client-side)
  const { getDailyHistory } = await import("@/lib/prices-client");
  const seriesByAsset = new Map<string, Map<string, number>>();
  await Promise.all(
    assets.map(async (a) => {
      const series = await getDailyHistory({ symbol: a.symbol, type: a.type, currency: a.currency });
      seriesByAsset.set(a.id, series);
    })
  );

  const stepsByAsset = new Map<string, Step[]>();
  for (const asset of assets) {
    stepsByAsset.set(asset.id, buildSteps(asset, txsByAsset.get(asset.id) ?? []));
  }

  const points: HistoryPoint[] = [];
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    let value = 0;
    let invested = 0;
    for (const asset of assets) {
      const assetTxs = txsByAsset.get(asset.id) ?? [];
      if (asset.createdAt.slice(0, 10) > d) continue; // asset did not exist yet
      const { qty, cost } = qtyAt(stepsByAsset.get(asset.id) ?? [], d);
      if (asset.type === "LOAN") {
        value -= qty;
      } else if (asset.type === "CASH") {
        value += qty;
        invested += qty;
      } else if (asset.type === "REAL_ESTATE") {
        value += manualValueAt(asset, assetTxs, d, { qty, cost });
        invested += qty * cost;
      } else {
        const series = seriesByAsset.get(asset.id);
        let price: number | null = null;
        if (series && series.size > 0) {
          price = d === todayStr && asset.symbol ? (quotes[asset.symbol]?.p ?? seriesLookup(series, d)) : seriesLookup(series, d);
        }
        if (price === null) {
          const manual = manualValueAt(asset, assetTxs, d, { qty, cost });
          value += manual;
          invested += qty * cost;
          continue;
        }
        value += qty * price;
        invested += qty * cost;
      }
    }
    points.push({ date: d, value: Math.round(value * 100) / 100, invested: Math.round(invested * 100) / 100 });
  }
  return points;
}

/** Daily price series for a single asset detail chart (EUR). */
export async function getAssetChart(asset: LocalAsset, quotes: Record<string, LiveQuote>): Promise<{ date: string; close: number }[]> {
  const { getDailyHistory } = await import("@/lib/prices-client");
  const series = await getDailyHistory({ symbol: asset.symbol, type: asset.type, currency: asset.currency });
  return [...series.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, close]) => ({ date, close }));
}
