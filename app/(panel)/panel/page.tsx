"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Sparkles, Wallet } from "lucide-react";
import { useLive } from "@/components/live-provider";
import { Card, LiveBadge, Change, Button, EmptyState, SegmentedControl, Spinner } from "@/components/ui";
import { AllocationDonut, PortfolioHistoryChart, type HistoryPoint } from "@/components/charts";
import { TYPE_META } from "@/lib/asset-meta";
import { formatEUR, formatPct, formatQty, timeAgo } from "@/lib/format";
import { loadDemo } from "@/lib/store";

const PERIODS = [
  { value: "7", label: "1S" },
  { value: "30", label: "1M" },
  { value: "90", label: "3M" },
  { value: "180", label: "6M" },
  { value: "365", label: "1A" },
] as const;

export default function PanelPage() {
  const { summary, loading, refresh, version, loadHistory } = useLive();
  const [days, setDays] = useState<(typeof PERIODS)[number]["value"]>("365");
  const [history, setHistory] = useState<HistoryPoint[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);

  const fetchHistory = useCallback(
    async (d: number) => {
      setHistoryLoading(true);
      try {
        setHistory(await loadHistory(d));
      } catch {
        setHistory([]);
      } finally {
        setHistoryLoading(false);
      }
    },
    [loadHistory]
  );

  useEffect(() => {
    fetchHistory(Number(days));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, version, fetchHistory]);

  async function demo() {
    setDemoLoading(true);
    try {
      loadDemo();
      await refresh();
    } finally {
      setDemoLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (!summary) return null;
  const hasAssets = summary.assets.length > 0;
  const holdings = [...summary.assets].filter((a) => a.type !== "CASH" && a.type !== "LOAN").sort((a, b) => b.value - a.value);
  const lastUpdate = summary.assets.reduce<number | null>((acc, a) => {
    if (!a.lastPriceUpdate) return acc;
    const t = new Date(a.lastPriceUpdate).getTime();
    return acc === null || t > acc ? t : acc;
  }, null);

  return (
    <div className="fade-in space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Resumen</h1>
          <p className="text-[13px] text-muted">
            {lastUpdate ? `Precios actualizados ${timeAgo(lastUpdate)}` : "Bienvenido"}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <LiveBadge />
          <Link href="/panel/activos?nuevo=1">
            <Button size="sm">
              <Plus size={15} /> Añadir
            </Button>
          </Link>
        </div>
      </div>

      {!hasAssets ? (
        <Card>
          <EmptyState
            icon={<Wallet size={26} />}
            title="Tu cartera está vacía"
            description="Añade tu primer activo para empezar a seguir tu patrimonio, o carga una cartera de ejemplo para ver cómo funciona."
            action={
              <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                <Link href="/panel/activos?nuevo=1">
                  <Button>
                    <Plus size={16} /> Añadir activo
                  </Button>
                </Link>
                <Button variant="secondary" onClick={demo} loading={demoLoading}>
                  <Sparkles size={16} /> Cargar cartera de ejemplo
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          {/* Net worth hero */}
          <Card className="relative overflow-hidden p-6">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: "radial-gradient(420px 180px at 85% 0%, rgba(16,185,129,0.09), transparent 70%)",
              }}
            />
            <p className="relative text-[13px] font-medium text-muted">Patrimonio neto</p>
            <div className="relative mt-1 flex flex-wrap items-end gap-x-4 gap-y-1">
              <p className="tnum text-[38px] font-bold leading-none tracking-tight sm:text-[46px]">
                {formatEUR(summary.netWorth)}
              </p>
              <div className="pb-1.5">
                <Change value={summary.dayPnl} className="text-[15px]" />
                <p className="mt-0.5 text-[11.5px] text-faint">hoy</p>
              </div>
            </div>
            <div className="relative mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: "Invertido", value: formatEUR(summary.invested, { compact: true }), sub: "coste de compra" },
                {
                  label: "Rentabilidad",
                  value: <Change value={summary.totalPnl} className="text-[16px] sm:text-[17px]" />,
                  sub: `${summary.totalPnlPct !== null ? formatPct(summary.totalPnlPct) : "—"} · total`,
                },
                { label: "Efectivo", value: formatEUR(summary.cash, { compact: true }), sub: "liquidez disponible" },
                { label: "Deuda", value: formatEUR(summary.debt, { compact: true }), sub: "principal pendiente" },
              ].map((s, i) => (
                <div key={i} className="min-w-0">
                  <p className="truncate text-[11.5px] font-medium uppercase tracking-wide text-faint">{s.label}</p>
                  <p className="mt-0.5 whitespace-nowrap text-[16px] font-bold sm:text-[17px]">{s.value}</p>
                  <p className="truncate text-[11px] text-faint">{s.sub}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* History + allocation */}
          <div className="grid gap-5 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-bold tracking-tight">Evolución del patrimonio</h2>
                  <p className="text-[12px] text-muted">Valor total (área) frente a lo aportado (línea)</p>
                </div>
                <SegmentedControl options={PERIODS.map((p) => ({ value: p.value, label: p.label }))} value={days} onChange={setDays} />
              </div>
              {historyLoading && !history ? (
                <div className="flex h-[260px] items-center justify-center">
                  <Spinner />
                </div>
              ) : (
                <PortfolioHistoryChart data={history ?? []} />
              )}
            </Card>

            <Card className="p-5 lg:col-span-2">
              <h2 className="text-[15px] font-bold tracking-tight">Asignación</h2>
              <p className="text-[12px] text-muted">Distribución por clase de activo</p>
              <AllocationDonut data={summary.allocation} height={200} />
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-2">
                {summary.allocation.map((a) => {
                  const meta = TYPE_META[a.type];
                  return (
                    <div key={a.type} className="flex items-center gap-2 text-[12.5px]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: meta.color }} />
                      <span className="text-muted">{meta.label}</span>
                      <span className="tnum ml-auto font-semibold">{a.pct !== null ? `${a.pct.toFixed(1)} %` : "—"}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Holdings */}
          <Card className="p-5">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-[15px] font-bold tracking-tight">Posiciones</h2>
              <Link href="/panel/activos" className="text-[13px] font-semibold text-accent hover:underline">
                Ver todos
              </Link>
            </div>
            <div className="divide-y divide-border-soft">
              {holdings.slice(0, 6).map((a) => {
                const meta = TYPE_META[a.type];
                return (
                  <Link
                    key={a.id}
                    href={`/panel/activo?id=${a.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border"
                      style={{ color: meta.color, background: `${meta.color}14` }}
                    >
                      <meta.Icon size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{a.name}</p>
                      <p className="truncate text-[12px] text-muted">
                        {formatQty(a.quantity)} {a.symbol ? `· ${a.symbol}` : ""} · {meta.label}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tnum text-[14.5px] font-bold">{formatEUR(a.value, { compact: true })}</p>
                      <Change value={a.unrealized + a.realized + a.income} pct={a.unrealizedPct} className="text-[12px]" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
