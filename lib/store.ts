// ---------------------------------------------------------------------------
// Local data store (localStorage) — single-user, no server needed.
// The whole portfolio lives in the browser: assets + transactions.
// ---------------------------------------------------------------------------

import type { AssetTypeValue, TxKindValue } from "@/lib/validation";

export type LocalAsset = {
  id: string;
  type: AssetTypeValue;
  name: string;
  symbol: string | null;
  currency: "EUR" | "USD";
  note: string | null;
  createdAt: string; // ISO
  initQuantity: number; // remaining principal for LOAN
  initAvgCost: number;
  initManualPrice: number | null;
};

export type LocalTx = {
  id: string;
  assetId: string;
  kind: TxKindValue;
  date: string; // ISO
  quantity: number | null;
  unitPrice: number | null;
  amount: number;
  fees: number;
  interest: number | null;
  realized: number | null;
  note: string | null;
};

export type PortfolioFile = {
  app: "patrimonio";
  version: 1;
  exportedAt: string;
  assets: LocalAsset[];
  transactions: LocalTx[];
};

const KEY = "patrimonio:v1";
const DAY = 86_400_000;

type Snapshot = { assets: LocalAsset[]; transactions: LocalTx[] };

let cache: Snapshot | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      /* ignore */
    }
  }
}

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadRaw(): Snapshot {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Snapshot>;
      cache = {
        assets: Array.isArray(parsed.assets) ? parsed.assets : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      };
    } else {
      cache = { assets: [], transactions: [] };
    }
  } catch {
    cache = { assets: [], transactions: [] };
  }
  return cache;
}

function persist(next: Snapshot): void {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full / private mode: keep in-memory copy
  }
  emit();
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getAssets(): LocalAsset[] {
  return loadRaw().assets;
}

export function getTransactions(): LocalTx[] {
  return loadRaw().transactions;
}

export function getAsset(id: string): LocalAsset | null {
  return loadRaw().assets.find((a) => a.id === id) ?? null;
}

export function getAssetTransactions(assetId: string): LocalTx[] {
  return loadRaw()
    .transactions.filter((t) => t.assetId === assetId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getAllTransactions(): LocalTx[] {
  return [...loadRaw().transactions].sort((a, b) => b.date.localeCompare(a.date));
}

// ---------------------------------------------------------------------------
// Validation (mirrors the old server-side zod rules, with es-ES messages)
// ---------------------------------------------------------------------------

export function parseNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isNaN(n) ? null : n;
}

export type CreateAssetInput = {
  type: AssetTypeValue;
  name: string;
  symbol?: string;
  quantity: number;
  unitPrice?: number | null;
  currentValue?: number | null;
  currency?: "EUR" | "USD";
  note?: string;
  date?: string; // ISO
};

/**
 * Create an asset plus its opening transaction(s), replicating the logic that
 * used to live in POST /api/assets. Returns the new asset id or an error
 * message in Spanish.
 */
export function addAsset(input: CreateAssetInput): { ok: true; id: string } | { ok: false; error: string } {
  const snap = loadRaw();
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "Ponle un nombre al activo" };
  const symbol = (input.symbol ?? "").trim().toUpperCase() || null;
  const isMarket = input.type === "CRYPTO" || input.type === "STOCK" || input.type === "ETF" || input.type === "FUND";
  if (isMarket && !symbol) return { ok: false, error: "Indica el símbolo (p. ej. BTC, AAPL, VWCE.DE)" };

  if (symbol) {
    const dup = snap.assets.find((a) => a.symbol === symbol && a.type === input.type);
    if (dup) return { ok: false, error: `Ya tienes ${dup.name} en tu cartera` };
  }

  const date = input.date && !Number.isNaN(new Date(input.date).getTime()) ? input.date : new Date().toISOString();
  if (new Date(date).getTime() > Date.now() + 60_000) return { ok: false, error: "La fecha no puede ser futura" };

  const asset: LocalAsset = {
    id: uid(),
    type: input.type,
    name: name || symbol || input.type,
    symbol,
    currency: input.currency === "USD" ? "USD" : "EUR",
    note: (input.note ?? "").trim() || null,
    createdAt: date,
    initQuantity: input.type === "LOAN" ? input.quantity : 0,
    initAvgCost: 0,
    initManualPrice: null,
  };

  const txs: LocalTx[] = [];
  const pushTx = (kind: TxKindValue, t: Partial<LocalTx>) =>
    txs.push({
      id: uid(),
      assetId: asset.id,
      kind,
      date,
      quantity: null,
      unitPrice: null,
      amount: 0,
      fees: 0,
      interest: null,
      realized: null,
      note: null,
      ...t,
    } as LocalTx);

  if (input.type === "LOAN") {
    // no opening transaction: the remaining principal is the creation snapshot
  } else if (input.type === "REAL_ESTATE") {
    const purchase = input.unitPrice ?? 0;
    pushTx("BUY", { quantity: 1, unitPrice: purchase, amount: purchase, note: "Compra del inmueble" });
    if (input.currentValue && input.currentValue > 0 && Math.abs(input.currentValue - purchase) > 0.005) {
      pushTx("VALUATION", { date: new Date().toISOString(), amount: input.currentValue, note: "Tasación inicial" });
    }
  } else if (input.type === "CASH") {
    pushTx("BUY", { quantity: input.quantity, unitPrice: 1, amount: input.quantity, note: "Depósito inicial" });
  } else {
    const price = input.unitPrice;
    if (price === null || price === undefined || !Number.isFinite(price)) {
      return { ok: false, error: "Indica el precio de compra (no hay precio de mercado disponible)" };
    }
    pushTx("BUY", { quantity: input.quantity, unitPrice: price, amount: input.quantity * price, note: "Posición inicial" });
  }

  persist({ assets: [...snap.assets, asset], transactions: [...snap.transactions, ...txs] });
  return { ok: true, id: asset.id };
}

export type CreateTxInput = {
  assetId: string;
  kind: TxKindValue;
  date: string; // ISO
  quantity?: number | null;
  unitPrice?: number | null;
  fees?: number | null;
  amount?: number | null;
  interest?: number | null;
  note?: string;
  fallbackPrice?: number | null; // current price when the user leaves it blank
};

const ALLOWED: Record<TxKindValue, AssetTypeValue[]> = {
  BUY: ["CRYPTO", "STOCK", "ETF", "FUND", "REAL_ESTATE", "CASH"],
  SELL: ["CRYPTO", "STOCK", "ETF", "FUND", "CASH"],
  INCOME: ["CRYPTO", "STOCK", "ETF", "FUND", "REAL_ESTATE", "CASH"],
  VALUATION: ["CRYPTO", "STOCK", "ETF", "FUND", "REAL_ESTATE"],
  PAYMENT: ["LOAN"],
};

/** Add a transaction, replicating POST /api/transactions (validations + recompute). */
export function addTx(input: CreateTxInput): { ok: true } | { ok: false; error: string } {
  const snap = loadRaw();
  const asset = snap.assets.find((a) => a.id === input.assetId);
  if (!asset) return { ok: false, error: "Activo no encontrado" };
  if (!ALLOWED[input.kind].includes(asset.type)) {
    return { ok: false, error: "Esa operación no aplica a este tipo de activo" };
  }

  let quantity: number | null = null;
  let unitPrice: number | null = null;
  let fees = 0;
  let interest: number | null = null;
  let amount = 0;

  if (input.kind === "BUY" || input.kind === "SELL") {
    quantity = input.quantity ?? 0;
    if (!(quantity > 0)) return { ok: false, error: "Indica la cantidad" };
    fees = input.fees ?? 0;
    if (asset.type === "CASH") {
      unitPrice = 1;
    } else {
      unitPrice = input.unitPrice ?? input.fallbackPrice ?? null;
    }
    if (unitPrice === null || !Number.isFinite(unitPrice)) {
      return { ok: false, error: "No hay precio disponible: indica el precio por unidad" };
    }
    if (unitPrice < 0) return { ok: false, error: "El precio no puede ser negativo" };
    if (input.kind === "SELL") {
      const current = currentQuantity(asset, snap.transactions.filter((t) => t.assetId === asset.id));
      if (quantity > current + 1e-9) {
        return { ok: false, error: `No puedes vender más de lo que tienes (${current})` };
      }
    }
    amount = quantity * unitPrice;
  } else if (input.kind === "INCOME" || input.kind === "VALUATION") {
    amount = input.amount ?? 0;
    if (!(amount > 0)) return { ok: false, error: "Indica el importe" };
  } else {
    // PAYMENT
    amount = input.amount ?? 0;
    if (!(amount > 0)) return { ok: false, error: "Indica la cuota mensual" };
    interest = input.interest ?? 0;
    if (interest < 0 || interest > amount) return { ok: false, error: "El interés debe estar entre 0 y la cuota" };
  }

  const tx: LocalTx = {
    id: uid(),
    assetId: asset.id,
    kind: input.kind,
    date: input.date,
    quantity,
    unitPrice,
    amount,
    fees,
    interest,
    realized: null,
    note: (input.note ?? "").trim() || null,
  };

  persist({ assets: snap.assets, transactions: [...snap.transactions, tx] });
  return { ok: true };
}

function currentQuantity(asset: LocalAsset, txs: LocalTx[]): number {
  // quick replay just for the SELL guard
  let qty = asset.initQuantity;
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.kind === "BUY") qty += t.quantity ?? 0;
    else if (t.kind === "SELL") qty -= t.quantity ?? 0;
    else if (t.kind === "PAYMENT") qty = Math.max(qty - Math.max(t.amount - (t.interest ?? 0), 0), 0);
  }
  return qty;
}

export function deleteAsset(id: string): void {
  const snap = loadRaw();
  persist({
    assets: snap.assets.filter((a) => a.id !== id),
    transactions: snap.transactions.filter((t) => t.assetId !== id),
  });
}

export function deleteTransaction(id: string): void {
  const snap = loadRaw();
  persist({ assets: snap.assets, transactions: snap.transactions.filter((t) => t.id !== id) });
}

export function clearAll(): void {
  persist({ assets: [], transactions: [] });
}

// ---------------------------------------------------------------------------
// Export / import (backup, move data between PC and iPhone)
// ---------------------------------------------------------------------------

export function exportPortfolio(): string {
  const snap = loadRaw();
  const file: PortfolioFile = {
    app: "patrimonio",
    version: 1,
    exportedAt: new Date().toISOString(),
    assets: snap.assets,
    transactions: snap.transactions,
  };
  return JSON.stringify(file, null, 2);
}

export function importPortfolio(jsonText: string): { ok: true; assets: number } | { ok: false; error: string } {
  let parsed: PortfolioFile;
  try {
    parsed = JSON.parse(jsonText) as PortfolioFile;
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido" };
  }
  if (!parsed || parsed.app !== "patrimonio" || !Array.isArray(parsed.assets) || !Array.isArray(parsed.transactions)) {
    return { ok: false, error: "Este archivo no parece una copia de seguridad de Patrimonio" };
  }
  persist({ assets: parsed.assets, transactions: parsed.transactions });
  return { ok: true, assets: parsed.assets.length };
}

// ---------------------------------------------------------------------------
// Demo portfolio (same data the old /api/demo route created)
// ---------------------------------------------------------------------------

type DemoAsset = {
  type: AssetTypeValue;
  name: string;
  symbol: string | null;
  currency: "EUR" | "USD";
  createdDaysAgo: number;
  initQuantity?: number;
  txs: {
    kind: TxKindValue;
    daysAgo: number;
    quantity?: number;
    unitPrice?: number;
    amount?: number;
    interest?: number;
    fees?: number;
    note?: string;
  }[];
};

const DEMO: DemoAsset[] = [
  {
    type: "CASH",
    name: "Efectivo (cuenta corriente)",
    symbol: null,
    currency: "EUR",
    createdDaysAgo: 420,
    txs: [
      { kind: "BUY", daysAgo: 420, quantity: 18000, unitPrice: 1, note: "Aportación inicial" },
      { kind: "BUY", daysAgo: 200, quantity: 4000, unitPrice: 1, note: "Nómina ahorrada" },
      { kind: "SELL", daysAgo: 60, quantity: 2500, unitPrice: 1, note: "Gastos vacaciones" },
      { kind: "INCOME", daysAgo: 90, amount: 45, note: "Intereses cuenta remunerada" },
    ],
  },
  {
    type: "CRYPTO",
    name: "Bitcoin",
    symbol: "BTC",
    currency: "EUR",
    createdDaysAgo: 420,
    txs: [
      { kind: "BUY", daysAgo: 420, quantity: 0.15, unitPrice: 24000, fees: 12, note: "Primer DCA" },
      { kind: "BUY", daysAgo: 250, quantity: 0.1, unitPrice: 52000, fees: 8 },
      { kind: "SELL", daysAgo: 60, quantity: 0.05, unitPrice: 51000, fees: 6, note: "Toma de beneficios parcial" },
      { kind: "BUY", daysAgo: 40, quantity: 0.1, unitPrice: 49000, fees: 7 },
    ],
  },
  {
    type: "CRYPTO",
    name: "Ethereum",
    symbol: "ETH",
    currency: "EUR",
    createdDaysAgo: 300,
    txs: [
      { kind: "BUY", daysAgo: 300, quantity: 2, unitPrice: 2200, fees: 10 },
      { kind: "BUY", daysAgo: 60, quantity: 2, unitPrice: 1250, fees: 6 },
      { kind: "INCOME", daysAgo: 30, amount: 38, note: "Staking" },
    ],
  },
  {
    type: "STOCK",
    name: "Apple Inc.",
    symbol: "AAPL",
    currency: "USD",
    createdDaysAgo: 380,
    txs: [
      { kind: "BUY", daysAgo: 380, quantity: 20, unitPrice: 150, fees: 3 },
      { kind: "BUY", daysAgo: 100, quantity: 10, unitPrice: 182, fees: 3 },
      { kind: "INCOME", daysAgo: 80, amount: 14.2, note: "Dividendo trimestral" },
      { kind: "INCOME", daysAgo: 20, amount: 15.1, note: "Dividendo trimestral" },
    ],
  },
  {
    type: "STOCK",
    name: "Microsoft Corporation",
    symbol: "MSFT",
    currency: "USD",
    createdDaysAgo: 360,
    txs: [{ kind: "BUY", daysAgo: 360, quantity: 12, unitPrice: 330, fees: 4 }],
  },
  {
    type: "STOCK",
    name: "NVIDIA Corporation",
    symbol: "NVDA",
    currency: "USD",
    createdDaysAgo: 200,
    txs: [
      { kind: "BUY", daysAgo: 200, quantity: 15, unitPrice: 75, fees: 2.5 },
      { kind: "BUY", daysAgo: 30, quantity: 10, unitPrice: 115, fees: 2.5 },
    ],
  },
  {
    type: "ETF",
    name: "Vanguard FTSE All-World (VWCE)",
    symbol: "VWCE.DE",
    currency: "EUR",
    createdDaysAgo: 400,
    txs: [
      { kind: "BUY", daysAgo: 400, quantity: 50, unitPrice: 118, fees: 5 },
      { kind: "BUY", daysAgo: 150, quantity: 30, unitPrice: 126, fees: 5 },
      { kind: "BUY", daysAgo: 15, quantity: 10, unitPrice: 132, fees: 5, note: "Aportación mensual" },
    ],
  },
  {
    type: "FUND",
    name: "Fondo Mercados Emergentes (Gestora Ibérica)",
    symbol: null,
    currency: "EUR",
    createdDaysAgo: 350,
    txs: [
      { kind: "BUY", daysAgo: 350, quantity: 3000, unitPrice: 18.5, fees: 0, note: "Traspaso desde fondo anterior" },
      { kind: "VALUATION", daysAgo: 2, amount: 61500, note: "VL actual del fondo" },
    ],
  },
  {
    type: "REAL_ESTATE",
    name: "Piso en Madrid (Chamberí)",
    symbol: null,
    currency: "EUR",
    createdDaysAgo: 900,
    txs: [
      { kind: "BUY", daysAgo: 900, quantity: 1, unitPrice: 250000, note: "Compra + gastos e impuestos" },
      { kind: "VALUATION", daysAgo: 60, amount: 292000, note: "Tasación por inmobiliaria" },
      { kind: "INCOME", daysAgo: 150, amount: 850, note: "Alquiler mensual" },
      { kind: "INCOME", daysAgo: 120, amount: 850, note: "Alquiler mensual" },
      { kind: "INCOME", daysAgo: 90, amount: 850, note: "Alquiler mensual" },
      { kind: "INCOME", daysAgo: 60, amount: 850, note: "Alquiler mensual" },
      { kind: "INCOME", daysAgo: 30, amount: 850, note: "Alquiler mensual" },
    ],
  },
  {
    type: "LOAN",
    name: "Hipoteca piso Madrid (1,85% fijo)",
    symbol: null,
    currency: "EUR",
    createdDaysAgo: 400,
    initQuantity: 168000,
    txs: Array.from({ length: 13 }, (_, i) => ({
      kind: "PAYMENT" as const,
      daysAgo: 370 - i * 28,
      amount: 850,
      interest: 245 + i,
      note: `Cuota hipoteca mes ${i + 1}`,
    })),
  },
];

const d = (daysAgo: number, hour = 12): string => new Date(Date.now() - daysAgo * DAY + hour * 3_600_000).toISOString();

export function loadDemo(): void {
  const assets: LocalAsset[] = [];
  let transactions: LocalTx[] = [];
  for (const demo of DEMO) {
    const asset: LocalAsset = {
      id: uid(),
      type: demo.type,
      name: demo.name,
      symbol: demo.symbol,
      currency: demo.currency,
      note: "Datos de ejemplo",
      createdAt: d(demo.createdDaysAgo),
      initQuantity: demo.type === "LOAN" ? (demo.initQuantity ?? 0) : 0,
      initAvgCost: 0,
      initManualPrice: null,
    };
    assets.push(asset);
    transactions = [
      ...transactions,
      ...demo.txs.map((t) => ({
        id: uid(),
        assetId: asset.id,
        kind: t.kind,
        date: d(t.daysAgo),
        quantity: t.quantity ?? null,
        unitPrice: t.unitPrice ?? null,
        amount: t.kind === "BUY" || t.kind === "SELL" ? (t.quantity ?? 0) * (t.unitPrice ?? 0) : t.amount ?? 0,
        fees: t.fees ?? 0,
        interest: t.interest ?? null,
        realized: null,
        note: t.note ?? null,
      })),
    ];
  }
  persist({ assets, transactions });
}
