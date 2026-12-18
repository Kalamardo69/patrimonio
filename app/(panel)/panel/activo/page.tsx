"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Trash2, ArrowDownLeft, ArrowUpRight, Landmark, Banknote } from "lucide-react";
import { useLive } from "@/components/live-provider";
import { Badge, Button, Card, Change, Dialog, Input, SegmentedControl, Spinner, LiveBadge } from "@/components/ui";
import { AssetPriceChart } from "@/components/charts";
import { TYPE_META, TX_META } from "@/lib/asset-meta";
import { formatEUR, formatNumber, formatQty, formatDate } from "@/lib/format";
import type { AssetState } from "@/components/live-provider";
import type { AssetType, TxKindValue } from "@/lib/validation";
import * as store from "@/lib/store";
import { getAssetChart, getRealizedMap } from "@/lib/portfolio-client";

type Tx = {
  id: string;
  kind: TxKindValue;
  date: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number;
  fees: number;
  interest: number | null;
  realized: number | null;
  note: string | null;
};

const RANGES = [
  { value: "30", label: "1M" },
  { value: "90", label: "3M" },
  { value: "180", label: "6M" },
  { value: "365", label: "1A" },
] as const;

const KINDS_BY_TYPE: Record<AssetType, TxKindValue[]> = {
  CRYPTO: ["BUY", "SELL", "INCOME"],
  STOCK: ["BUY", "SELL", "INCOME"],
  ETF: ["BUY", "SELL", "INCOME"],
  FUND: ["BUY", "SELL", "INCOME", "VALUATION"],
  REAL_ESTATE: ["INCOME", "VALUATION"],
  LOAN: ["PAYMENT"],
  CASH: ["BUY", "SELL", "INCOME"],
};

function AddTxDialog({
  open,
  onClose,
  assetId,
  type,
  price,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  assetId: string;
  type: AssetType;
  price: number | null;
  onDone: () => void;
}) {
  const kinds = KINDS_BY_TYPE[type];
  const [kind, setKind] = useState<TxKindValue>(kinds[0]);
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState(price !== null ? String(price) : "");
  const [fees, setFees] = useState("");
  const [amount, setAmount] = useState("");
  const [interest, setInterest] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind(kinds[0]);
      setQuantity("");
      setUnitPrice(price !== null ? String(price) : "");
      setFees("");
      setAmount("");
      setInterest("");
      setNote("");
      setError(null);
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      setDate(d.toISOString().slice(0, 16));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const num = (v: string) => (v.trim() ? v : undefined);
      const result = store.addTx({
        assetId,
        kind,
        date: new Date(date).toISOString(),
        quantity: store.parseNumber(quantity),
        unitPrice: store.parseNumber(unitPrice),
        fees: store.parseNumber(fees) ?? 0,
        amount: store.parseNumber(amount),
        interest: store.parseNumber(interest),
        note: note || undefined,
        fallbackPrice: price,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      onDone();
    } catch {
      setError("Error al guardar el movimiento");
    } finally {
      setSaving(false);
    }
  }

  const kindMeta: Record<TxKindValue, { label: string; icon: typeof Plus }> = {
    BUY: { label: "Comprar", icon: ArrowDownLeft },
    SELL: { label: "Vender", icon: ArrowUpRight },
    INCOME: { label: "Renta / dividendo", icon: Banknote },
    VALUATION: { label: "Actualizar valor", icon: Landmark },
    PAYMENT: { label: "Pagar cuota", icon: Landmark },
  };

  return (
    <Dialog open={open} onClose={onClose} title="Registrar movimiento">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((k) => {
            const m = kindMeta[k];
            return (
              <button
                type="button"
                key={k}
                onClick={() => setKind(k)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition-all ${
                  kind === k ? "border-accent/50 bg-accent-soft text-accent" : "border-border bg-surface-2 text-muted hover:text-foreground"
                }`}
              >
                <m.icon size={15} />
                {m.label}
              </button>
            );
          })}
        </div>

        {(kind === "BUY" || kind === "SELL") && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Cantidad" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
              <Input
                label="Precio (€/ud.)"
                inputMode="decimal"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                hint={price !== null ? `En mercado: ${formatEUR(price, { decimals: 4 })}` : undefined}
              />
            </div>
            <Input label="Comisiones (€)" inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} placeholder="0" />
          </>
        )}

        {kind === "INCOME" && (
          <Input
            label="Importe recibido (€)"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="50"
            hint="Dividendos, alquiler, staking…"
            required
          />
        )}

        {kind === "VALUATION" && (
          <Input
            label="Valor actual total (€)"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="295000"
            hint={type === "REAL_ESTATE" ? "Tasación o valor de mercado estimado" : "Valor liquidativo total de la posición"}
            required
          />
        )}

        {kind === "PAYMENT" && (
          <div className="grid grid-cols-2 gap-4">
            <Input label="Cuota total (€)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            <Input
              label="Interés del mes (€)"
              inputMode="decimal"
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              placeholder="0"
              hint="El resto amortiza principal"
            />
          </div>
        )}

        <Input label="Fecha" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Input label="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} />

        {error && <p className="rounded-xl border border-down/30 bg-down/10 px-3.5 py-2.5 text-[13px] text-down">{error}</p>}
        <Button type="submit" className="w-full" loading={saving}>
          Guardar movimiento
        </Button>
      </form>
    </Dialog>
  );
}

const fmtPrice = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : formatEUR(v, { decimals: Math.abs(v) >= 1 ? 2 : 4 });

function AssetDetail() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const router = useRouter();
  const { assets, refresh, quotes } = useLive();
  const [transactions, setTransactions] = useState<Tx[] | null>(null);
  const [chart, setChart] = useState<{ date: string; close: number }[]>([]);
  const [chartLoaded, setChartLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [txOpen, setTxOpen] = useState(false);
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("365");
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const asset = store.getAsset(id);
      if (!asset) {
        setTransactions([]);
        return;
      }
      const raw = store.getAssetTransactions(id);
      const realized = getRealizedMap([asset], raw);
      setTransactions(
        raw
          .slice()
          .reverse()
          .map((t) => ({ ...t, realized: realized.get(t.id) ?? t.realized }))
      );
      const series = await getAssetChart(asset, quotes);
      setChart(series);
    } finally {
      setChartLoaded(true);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (id) load();
    else setLoading(false);
  }, [id, load]);

  const live = useMemo<AssetState | null>(() => assets.find((a) => a.id === id) ?? null, [assets, id]);

  const chartSlice = useMemo(() => {
    const n = Number(range);
    return chart.slice(-n);
  }, [chart, range]);

  function deleteTx(txId: string) {
    store.deleteTransaction(txId);
    load();
  }

  function deleteAssetLocal() {
    if (!confirm("¿Eliminar este activo y todos sus movimientos? Esta acción no se puede deshacer.")) return;
    setDeleting(true);
    try {
      store.deleteAsset(id);
      void refresh();
      router.push("/panel/activos");
    } finally {
      setDeleting(false);
    }
  }

  if (loading || !chartLoaded) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (!live || !transactions) {
    return (
      <Card className="p-8 text-center text-sm text-muted">
        Activo no encontrado.{" "}
        <button className="text-accent underline" onClick={() => router.push("/panel/activos")}>
          Volver a activos
        </button>
      </Card>
    );
  }

  const meta = TYPE_META[live.type];
  const totalPnl = live.unrealized + live.realized + live.income;
  const isLoan = live.type === "LOAN";
  const interestPaid = transactions.reduce((acc, t) => acc + (t.interest ?? 0), 0);

  return (
    <div className="fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/panel/activos")}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-border text-muted transition-colors hover:text-foreground"
            aria-label="Volver"
          >
            <ArrowLeft size={17} />
          </button>
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-border"
            style={{ color: meta.color, background: `${meta.color}14` }}
          >
            <meta.Icon size={20} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[19px] font-bold tracking-tight">{live.name}</h1>
              {live.isLive && <LiveBadge />}
            </div>
            <p className="text-[12.5px] text-muted">
              {meta.label}
              {live.symbol ? ` · ${live.symbol}` : ""}
              {live.note ? ` · ${live.note}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setTxOpen(true)}>
            <Plus size={15} /> Movimiento
          </Button>
          <Button size="sm" variant="danger" onClick={deleteAssetLocal} loading={deleting} aria-label="Eliminar activo">
            <Trash2 size={15} />
          </Button>
        </div>
      </div>

      {/* Value hero */}
      <Card className="p-6">
        <p className="text-[13px] font-medium text-muted">{isLoan ? "Principal pendiente" : "Valor actual"}</p>
        <div className="mt-1 flex flex-wrap items-end gap-x-4 gap-y-1">
          <p className="tnum text-[34px] font-bold leading-none tracking-tight">
            {isLoan ? formatEUR(-live.value) : formatEUR(live.value)}
          </p>
          {!live.isLive && live.type !== "CASH" && !isLoan && <Change value={live.dayChange} pct={live.dayPct} className="pb-1 text-[14px]" />}
        </div>
        {!isLoan && (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Cantidad</p>
              <p className="tnum mt-0.5 text-[15px] font-bold">{formatQty(live.quantity)}</p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Precio medio</p>
              <p className="tnum mt-0.5 text-[15px] font-bold">{live.avgCost > 0 ? fmtPrice(live.avgCost) : "—"}</p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Aportado</p>
              <p className="tnum mt-0.5 text-[15px] font-bold">{formatEUR(live.invested)}</p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Rentabilidad</p>
              <div className="mt-0.5">
                <Change value={totalPnl} pct={live.unrealizedPct} className="text-[15px]" />
              </div>
            </div>
          </div>
        )}
        {isLoan && (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Intereses pagados</p>
              <p className="tnum mt-0.5 text-[15px] font-bold text-down">{formatEUR(interestPaid)}</p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-faint">Cuotas registradas</p>
              <p className="tnum mt-0.5 text-[15px] font-bold">{transactions.filter((t) => t.kind === "PAYMENT").length}</p>
            </div>
          </div>
        )}
      </Card>

      {/* Price chart */}
      {live.type !== "CASH" && live.type !== "LOAN" && (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold tracking-tight">Precio por unidad</h2>
              <p className="text-[12px] text-muted">
                {live.price !== null ? fmtPrice(live.price) : "sin precio en vivo ahora"} · en euros
              </p>
            </div>
            <SegmentedControl options={RANGES.map((r) => ({ value: r.value, label: r.label }))} value={range} onChange={setRange} />
          </div>
          <AssetPriceChart data={chartSlice} color={meta.color} />
          {chartSlice.length >= 2 && (
            <div className="mt-2 flex items-center justify-between px-1 text-[12px] text-muted">
              <span>Var. periodo</span>
              <span
                className={`tnum font-bold ${
                  chartSlice[chartSlice.length - 1].close >= chartSlice[0].close ? "text-up" : "text-down"
                }`}
              >
                {formatNumber(
                  ((chartSlice[chartSlice.length - 1].close - chartSlice[0].close) / chartSlice[0].close) * 100,
                  2
                )}{" "}
                %
              </span>
            </div>
          )}
        </Card>
      )}

      {/* Transactions */}
      <Card className="p-5">
        <h2 className="mb-2 text-[15px] font-bold tracking-tight">Movimientos</h2>
        {transactions.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">Sin movimientos todavía</p>
        ) : (
          <div className="divide-y divide-border-soft">
            {transactions.map((t) => {
              const m = TX_META[t.kind];
              return (
                <div key={t.id} className="group flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge tone={t.kind === "BUY" ? "up" : t.kind === "SELL" || t.kind === "PAYMENT" ? "down" : "neutral"}>
                        {m.label}
                      </Badge>
                      <span className="text-[12.5px] text-muted">{formatDate(t.date)}</span>
                    </div>
                    <p className="mt-1 truncate text-[12.5px] text-muted">
                      {t.kind === "BUY" || t.kind === "SELL"
                        ? `${formatQty(t.quantity)} × ${fmtPrice(t.unitPrice ?? 0)}${t.fees ? ` · com. ${formatEUR(t.fees)}` : ""}`
                        : t.kind === "PAYMENT"
                          ? `Cuota ${formatEUR(t.amount)}${t.interest ? ` · interés ${formatEUR(t.interest)}` : ""}`
                          : t.kind === "VALUATION"
                            ? `Valor: ${formatEUR(t.amount)}`
                            : `Ingreso ${formatEUR(t.amount)}`}
                      {t.realized !== null && t.realized !== undefined && t.kind === "SELL" && Math.abs(t.realized) > 0.005 && (
                        <span className={t.realized >= 0 ? "text-up" : "text-down"}>
                          {" "}
                          · realizada {t.realized >= 0 ? "+" : ""}
                          {formatEUR(t.realized)}
                        </span>
                      )}
                    </p>
                    {t.note && <p className="mt-0.5 truncate text-[11.5px] text-faint">{t.note}</p>}
                  </div>
                  <p className={`tnum text-[14px] font-bold ${t.kind === "BUY" || t.kind === "INCOME" ? "text-up" : t.kind === "VALUATION" ? "text-foreground" : "text-foreground"}`}>
                    {t.kind === "VALUATION" ? "" : m.sign}
                    {formatEUR(t.amount, { compact: true })}
                  </p>
                  <button
                    onClick={() => deleteTx(t.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-faint opacity-0 transition-all hover:bg-down/10 hover:text-down group-hover:opacity-100"
                    aria-label="Eliminar movimiento"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <AddTxDialog
        open={txOpen}
        onClose={() => setTxOpen(false)}
        assetId={live.id}
        type={live.type}
        price={live.price}
        onDone={load}
      />
    </div>
  );
}

export default function AssetDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Spinner className="h-6 w-6" />
        </div>
      }
    >
      <AssetDetail />
    </Suspense>
  );
}
