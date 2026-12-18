"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search, Sparkles, Briefcase } from "lucide-react";
import { useLive, type AssetState } from "@/components/live-provider";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { AddAssetDialog } from "@/components/add-asset-dialog";
import { TYPE_META } from "@/lib/asset-meta";
import { formatEUR, formatPct, formatQty } from "@/lib/format";
import { loadDemo } from "@/lib/store";
import type { AssetType } from "@/lib/validation";

/** Briefly flashes green/red when the live price of an asset changes. */
function usePriceFlash(price: number | null): string {
  const prev = useRef<number | null>(null);
  const [cls, setCls] = useState("");
  useEffect(() => {
    if (price === null) return;
    if (prev.current !== null && prev.current !== price) {
      setCls(price > prev.current ? "flash-up" : "flash-down");
      const t = setTimeout(() => setCls(""), 1000);
      prev.current = price;
      return () => clearTimeout(t);
    }
    prev.current = price;
  }, [price]);
  return cls;
}

function AssetRow({ asset }: { asset: AssetState }) {
  const meta = TYPE_META[asset.type];
  const flash = usePriceFlash(asset.price);
  const totalPnl = asset.type === "LOAN" ? null : asset.unrealized + asset.realized + asset.income;
  return (
    <Link
      href={`/panel/activo?id=${asset.id}`}
      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2"
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border ${flash}`}
        style={{ color: meta.color, background: `${meta.color}14` }}
      >
        <meta.Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[14px] font-semibold">{asset.name}</p>
          {asset.isLive && (
            <span className="live-dot inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-label="precio en vivo" />
          )}
        </div>
        <p className="truncate text-[12px] text-muted">
          {asset.type === "LOAN" ? `Pendiente: ${formatQty(asset.quantity)} €` : `${formatQty(asset.quantity)}${asset.symbol ? ` · ${asset.symbol}` : ""}`}
        </p>
      </div>
      <div className="text-right">
        <p className={`tnum rounded px-1 text-[14.5px] font-bold ${flash}`}>
          {asset.type === "LOAN" ? formatEUR(-asset.value, { compact: true }) : formatEUR(asset.value, { compact: true })}
        </p>
        {asset.type === "LOAN" ? (
          <p className="text-[12px] text-muted">deuda</p>
        ) : (
          <p className={`tnum text-[12px] font-semibold ${totalPnl === null ? "text-faint" : totalPnl >= 0 ? "text-up" : "text-down"}`}>
            {totalPnl === null ? "—" : `${totalPnl >= 0 ? "+" : ""}${formatEUR(totalPnl, { compact: true })}`}
          </p>
        )}
      </div>
      <div className="hidden w-[86px] text-right sm:block">
        {asset.dayPct !== null && asset.dayPct !== undefined ? (
          <Badge tone={asset.dayPct >= 0 ? "up" : "down"} className="tnum">
            {formatPct(asset.dayPct)}
          </Badge>
        ) : (
          <span className="text-[12px] text-faint">—</span>
        )}
        <p className="tnum mt-0.5 text-[11px] text-faint">
          {asset.price !== null ? formatEUR(asset.price, { decimals: asset.price >= 1000 ? 0 : 2 }) : ""}
        </p>
      </div>
    </Link>
  );
}

export default function ActivosPage() {
  const { summary, loading, refresh } = useLive();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("nuevo") === "1") setDialogOpen(true);
  }, []);

  const groups = useMemo(() => {
    if (!summary) return [];
    const q = query.trim().toLowerCase();
    const assets = q
      ? summary.assets.filter(
          (a) => a.name.toLowerCase().includes(q) || (a.symbol ?? "").toLowerCase().includes(q)
        )
      : summary.assets;
    const map = new Map<AssetType, AssetState[]>();
    for (const a of assets) {
      const arr = map.get(a.type) ?? [];
      arr.push(a);
      map.set(a.type, arr);
    }
    const order = Object.keys(TYPE_META) as AssetType[];
    return order
      .filter((t) => map.has(t))
      .map((t) => ({
        type: t,
        assets: (map.get(t) ?? []).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)),
        total: (map.get(t) ?? []).reduce((acc, a) => acc + a.value, 0),
      }));
  }, [summary, query]);

  async function loadDemoLocal() {
    setDemoLoading(true);
    try {
      loadDemo();
      await refresh();
    } finally {
      setDemoLoading(false);
    }
  }

  if (loading) return null;
  const hasAssets = (summary?.assets.length ?? 0) > 0;

  return (
    <div className="fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold tracking-tight">Activos</h1>
        <Button size="sm" onClick={() => setDialogOpen(true)}>
          <Plus size={15} /> Añadir activo
        </Button>
      </div>

      {hasAssets && (
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <input
            placeholder="Buscar por nombre o símbolo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-4 text-[14.5px] outline-none transition-colors placeholder:text-faint focus:border-accent/60"
          />
        </div>
      )}

      {!hasAssets ? (
        <Card>
          <EmptyState
            icon={<Briefcase size={26} />}
            title="Aún no hay activos"
            description="Añade cripto, acciones, ETFs, fondos, inmuebles, préstamos o efectivo para seguir todo tu patrimonio en un solo sitio."
            action={
              <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                <Button onClick={() => setDialogOpen(true)}>
                  <Plus size={16} /> Añadir activo
                </Button>
                <Button variant="secondary" onClick={loadDemoLocal} loading={demoLoading}>
                  <Sparkles size={16} /> Cartera de ejemplo
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => {
            const meta = TYPE_META[g.type];
            return (
              <Card key={g.type} className="overflow-hidden p-4">
                <div className="mb-1 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ color: meta.color, background: `${meta.color}14` }}>
                      <meta.Icon size={14} />
                    </span>
                    <h2 className="text-[14.5px] font-bold">{meta.label}</h2>
                    <span className="text-[12px] text-faint">{g.assets.length}</span>
                  </div>
                  <p className="tnum text-[14.5px] font-bold">
                    {formatEUR(g.total, { compact: true })}
                    {g.type === "LOAN" ? " de deuda" : ""}
                  </p>
                </div>
                <div className="divide-y divide-border-soft">
                  {g.assets.map((a) => (
                    <AssetRow key={a.id} asset={a} />
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddAssetDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={() => {
          refresh();
        }}
      />
    </div>
  );
}
