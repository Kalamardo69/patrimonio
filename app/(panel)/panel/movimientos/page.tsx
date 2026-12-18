"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Trash2 } from "lucide-react";
import { useLive } from "@/components/live-provider";
import { Badge, Card, EmptyState } from "@/components/ui";
import { TYPE_META, TX_META } from "@/lib/asset-meta";
import { formatEUR, formatQty, formatDate } from "@/lib/format";
import * as store from "@/lib/store";
import { getRealizedMap } from "@/lib/portfolio-client";

const FILTERS = [
  { value: "ALL", label: "Todos" },
  { value: "BUY", label: "Compras" },
  { value: "SELL", label: "Ventas" },
  { value: "INCOME", label: "Rentas" },
  { value: "VALUATION", label: "Tasaciones" },
  { value: "PAYMENT", label: "Cuotas" },
] as const;

export default function MovimientosPage() {
  const { refresh } = useLive();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("ALL");
  const [tick, setTick] = useState(0);

  const txs = useMemo(() => {
    const assets = store.getAssets();
    const transactions = store.getAllTransactions();
    const realized = getRealizedMap(assets, transactions);
    return transactions.map((t) => {
      const asset = assets.find((a) => a.id === t.assetId) ?? null;
      return {
        ...t,
        realized: realized.get(t.id) ?? t.realized,
        asset: asset ? { id: asset.id, name: asset.name, symbol: asset.symbol, type: asset.type } : null,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, tick]);

  function remove(id: string) {
    store.deleteTransaction(id);
    setTick((n) => n + 1);
    void refresh();
  }

  const filtered = useMemo(() => {
    return filter === "ALL" ? txs : txs.filter((t) => t.kind === filter);
  }, [txs, filter]);

  return (
    <div className="fade-in space-y-5">
      <h1 className="text-[22px] font-bold tracking-tight">Movimientos</h1>

      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              filter === f.value ? "border-accent/40 bg-accent-soft text-accent" : "border-border bg-surface-2 text-muted hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card className="p-4">
        {txs.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight size={26} />}
            title="Sin movimientos"
            description="Las compras, ventas, rentas y cuotas que registres aparecerán aquí."
          />
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-faint">No hay movimientos de este tipo</p>
        ) : (
          <div className="divide-y divide-border-soft">
            {filtered.map((t) => {
              const m = TX_META[t.kind];
              const meta = t.asset ? TYPE_META[t.asset.type as keyof typeof TYPE_META] : null;
              return (
                <div key={t.id} className="group flex items-center gap-3 py-3">
                  {meta && (
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border"
                      style={{ color: meta.color, background: `${meta.color}14` }}
                    >
                      <meta.Icon size={16} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.asset && (
                        <Link href={`/panel/activo?id=${t.asset.id}`} className="text-[14px] font-semibold hover:text-accent">
                          {t.asset.name}
                        </Link>
                      )}
                      <Badge tone={t.kind === "BUY" || t.kind === "INCOME" ? "up" : t.kind === "SELL" || t.kind === "PAYMENT" ? "down" : "neutral"}>
                        {m.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {formatDate(t.date)}
                      {t.quantity !== null && t.unitPrice !== null
                        ? ` · ${formatQty(t.quantity)} × ${formatEUR(t.unitPrice, { decimals: 4 })}`
                        : t.kind === "PAYMENT" && t.interest
                          ? ` · interés ${formatEUR(t.interest)}`
                          : ""}
                      {t.note ? ` · ${t.note}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`tnum text-[14px] font-bold ${t.kind === "BUY" || t.kind === "INCOME" ? "text-up" : ""}`}>
                      {t.kind === "VALUATION" ? "" : m.sign}
                      {formatEUR(t.amount, { compact: true })}
                    </p>
                    {t.realized !== null && t.realized !== undefined && Math.abs(t.realized) > 0.005 && (
                      <p className={`tnum text-[11.5px] ${t.realized >= 0 ? "text-up" : "text-down"}`}>
                        · realizada {t.realized >= 0 ? "+" : ""}
                        {formatEUR(t.realized, { compact: true })}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => remove(t.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint opacity-0 transition-all hover:bg-down/10 hover:text-down group-hover:opacity-100"
                    aria-label="Eliminar"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
