"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AssetType } from "@/lib/validation";
import type { LiveQuote } from "@/lib/prices-client";
import { poller } from "@/lib/prices-client";
import * as store from "@/lib/store";
import {
  computeAssetStates,
  getPortfolioSummary,
  getPortfolioHistory,
  type AssetState,
  type PortfolioSummary,
  type HistoryPoint,
} from "@/lib/portfolio-client";

export type { AssetState, PortfolioSummary, HistoryPoint };
export type { LiveQuote };

type LiveContextValue = {
  assets: AssetState[];
  summary: PortfolioSummary | null;
  quotes: Record<string, LiveQuote>;
  connected: boolean;
  version: number;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  loadHistory: (days: number) => Promise<HistoryPoint[]>;
};

const LiveContext = createContext<LiveContextValue | null>(null);

export function useLive(): LiveContextValue {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error("useLive fuera de LiveProvider");
  return ctx;
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const [raw, setRaw] = useState<{ assets: store.LocalAsset[]; transactions: store.LocalTx[] }>({
    assets: [],
    transactions: [],
  });
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [version, setVersion] = useState(0);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const everLoaded = useRef(false);
  const quotesRef = useRef<Record<string, LiveQuote>>({});

  const readStore = useCallback(() => {
    setRaw({ assets: store.getAssets(), transactions: store.getTransactions() });
  }, []);

  // initial read + subscribe to any store mutation (dialogs, other tabs)
  useEffect(() => {
    readStore();
    everLoaded.current = true;
    setLoading(false);
    const unsub = store.subscribe(() => readStore());
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "patrimonio:v1") readStore();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      unsub();
      window.removeEventListener("storage", onStorage);
    };
  }, [readStore]);

  // tell the price poller which symbols we need, refresh quotes on change
  useEffect(() => {
    const rows = raw.assets
      .filter((a) => a.symbol)
      .map((a) => ({ symbol: a.symbol as string, type: a.type, currency: a.currency }));
    if (rows.length > 0) poller.want(rows);
  }, [raw.assets]);

  // subscribe to live quotes
  useEffect(() => {
    const unsub = poller.subscribe((q, v) => {
      quotesRef.current = q;
      setQuotes(q);
      setVersion(v);
      setConnected(true);
    });
    const healthTimer = setInterval(() => {
      // last successful fetch older than 5 min => show "reconnecting"
      setConnected(Date.now() - poller.lastUpdate < 5 * 60_000);
    }, 30_000);
    return () => {
      unsub();
      clearInterval(healthTimer);
    };
  }, []);

  const refresh = useCallback(async () => {
    readStore();
  }, [readStore]);

  const loadHistory = useCallback(
    async (days: number): Promise<HistoryPoint[]> => {
      try {
        return await getPortfolioHistory(raw.assets, raw.transactions, quotesRef.current, days);
      } catch {
        return [];
      }
    },
    [raw.assets, raw.transactions]
  );

  const summary = useMemo(() => {
    if (raw.assets.length === 0 && raw.transactions.length === 0) {
      return getPortfolioSummary([], [], {});
    }
    return getPortfolioSummary(raw.assets, raw.transactions, quotes);
  }, [raw, quotes]);

  const assets = useMemo(() => computeAssetStates(raw.assets, raw.transactions, quotes), [raw, quotes]);

  const value: LiveContextValue = {
    assets,
    summary,
    quotes,
    connected,
    version,
    loading: loading && !everLoaded.current,
    error: null,
    refresh,
    loadHistory,
  };

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}
