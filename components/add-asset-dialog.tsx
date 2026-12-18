"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Check } from "lucide-react";
import { Button, Dialog, Input, Spinner } from "@/components/ui";
import { ASSET_TYPES, ASSET_TYPE_LABELS, type AssetTypeValue } from "@/lib/validation";
import { TYPE_META } from "@/lib/asset-meta";
import { formatEUR } from "@/lib/format";
import * as store from "@/lib/store";
import { fetchQuote, poller, resolveCryptoSymbol, searchYahooSymbols, getUsdPerEur } from "@/lib/prices-client";

type Resolved = { symbol: string; name: string; currency: string; price: number | null };
type SearchHit = { symbol: string; name: string; exchange: string | null; type: string | null };

const MARKET_TYPES: AssetTypeValue[] = ["CRYPTO", "STOCK", "ETF", "FUND"];

function todayISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function AddAssetDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [type, setType] = useState<AssetTypeValue>("CRYPTO");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolvedName = useRef<string | null>(null);

  const isMarket = MARKET_TYPES.includes(type);

  function reset() {
    setStep(1);
    setType("CRYPTO");
    setName("");
    setSymbol("");
    setResolved(null);
    setHits(null);
    setQuantity("");
    setUnitPrice("");
    setCurrentValue("");
    setNote("");
    setDate(todayISO());
    setError(null);
    resolvedName.current = null;
  }

  function close() {
    onClose();
    setTimeout(reset, 250);
  }

  // Auto-search Yahoo symbols (stocks/ETFs/funds) while typing
  useEffect(() => {
    if (!open || type === "CRYPTO" || symbol.trim().length < 2) {
      setHits(null);
      return;
    }
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        setHits(await searchYahooSymbols(symbol.trim()));
      } catch {
        setHits(null);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [symbol, open, type]);

  async function resolveSymbol(sym: string) {
    if (!sym.trim()) return;
    setResolving(true);
    setError(null);
    setHits(null);
    try {
      const clean = sym.trim().toUpperCase();
      if (type === "CRYPTO") {
        const pair = await resolveCryptoSymbol(clean);
        if (!pair) {
          setResolved(null);
          setError(`No se encontró "${clean}" en Binance. Prueba con el ticker (BTC, ETH, SOL...)`);
          return;
        }
        const quote = await fetchQuote(clean, "CRYPTO");
        const price = quote?.p ?? null;
        setResolved({ symbol: clean, name: "", currency: pair.currency === "USD" ? "USD" : "EUR", price });
        if (quote) poller.inject(clean, quote);
        if (!unitPrice && price !== null) setUnitPrice(String(Math.round(price * 10000) / 10000));
      } else {
        const { resolveYahooSymbol } = await import("@/lib/prices-client");
        const meta = await resolveYahooSymbol(clean);
        if (!meta || meta.price === null) {
          setResolved(null);
          setError(
            `No se pudo verificar "${clean}" (Yahoo Finance puede estar saturado). Comprueba el símbolo o reinténtalo.`
          );
          return;
        }
        const quote = await fetchQuote(clean, type);
        const price = quote?.p ?? null;
        setResolved({ symbol: meta.symbol, name: meta.name ?? "", currency: meta.currency, price });
        resolvedName.current = meta.name ?? null;
        if (quote) poller.inject(meta.symbol, quote);
        if (!name && meta.name) setName(meta.name);
        if (!unitPrice && price !== null) setUnitPrice(String(Math.round(price * 10000) / 10000));
      }
    } catch {
      setResolved(null);
      setError("No se pudo verificar el símbolo. Inténtalo de nuevo.");
    } finally {
      setResolving(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const q = store.parseNumber(quantity) ?? 0;
      const result = store.addAsset({
        type,
        name,
        symbol: isMarket ? symbol.trim().toUpperCase() : undefined,
        quantity: type === "LOAN" || type === "CASH" || isMarket ? q : 1,
        unitPrice: store.parseNumber(unitPrice),
        currentValue: store.parseNumber(currentValue),
        currency: resolved?.currency === "USD" ? "USD" : "EUR",
        note: note || undefined,
        date: type === "LOAN" ? undefined : new Date(date).toISOString(),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      close();
      onCreated();
    } catch {
      setError("No se pudo crear el activo");
    } finally {
      setSaving(false);
    }
  }

  const canSubmit =
    type === "LOAN" || type === "CASH"
      ? quantity.trim().length > 0 && name.trim().length > 0
      : type === "REAL_ESTATE"
        ? name.trim().length > 0 && unitPrice.trim().length > 0
        : name.trim().length > 0 && symbol.trim().length > 0 && quantity.trim().length > 0 && (resolved !== null || type === "CRYPTO");

  return (
    <Dialog open={open} onClose={close} title={step === 1 ? "Nuevo activo" : undefined} wide={step === 2}>
      {step === 1 ? (
        <div>
          <p className="mb-4 text-[14px] text-muted">¿Qué quieres añadir a tu cartera?</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {ASSET_TYPES.map((t) => {
              const meta = TYPE_META[t];
              return (
                <button
                  key={t}
                  onClick={() => {
                    setType(t);
                    setStep(2);
                    setError(null);
                  }}
                  className="group flex flex-col items-start gap-2.5 rounded-2xl border border-border bg-surface-2 p-4 text-left transition-all hover:border-accent/40 hover:bg-accent-soft"
                >
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-border"
                    style={{ color: meta.color, background: `${meta.color}14` }}
                  >
                    <meta.Icon size={18} />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">{ASSET_TYPE_LABELS[t]}</span>
                    <span className="block text-[11.5px] text-faint">
                      {t === "CRYPTO" && "BTC, ETH, SOL…"}
                      {t === "STOCK" && "Apple, Nvidia…"}
                      {t === "ETF" && "VWCE, CSPX…"}
                      {t === "FUND" && "fondos indexados"}
                      {t === "REAL_ESTATE" && "pisos, locales"}
                      {t === "LOAN" && "hipoteca, coche"}
                      {t === "CASH" && "cuenta corriente"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border"
                style={{ color: TYPE_META[type].color, background: `${TYPE_META[type].color}14` }}
              >
                {(() => {
                  const I = TYPE_META[type].Icon;
                  return <I size={16} />;
                })()}
              </span>
              <div>
                <p className="text-[15px] font-bold leading-tight">{ASSET_TYPE_LABELS[type]}</p>
                <button type="button" onClick={() => setStep(1)} className="text-[12px] text-accent hover:underline">
                  cambiar tipo
                </button>
              </div>
            </div>
            {resolved && (
              <span className="flex items-center gap-1.5 rounded-full border border-up/25 bg-up/10 px-2.5 py-1 text-[11.5px] font-semibold text-up">
                <Check size={12} /> {resolved.symbol}
              </span>
            )}
          </div>

          {isMarket && (
            <>
              <div>
                <Input
                  label={type === "CRYPTO" ? "Símbolo (Binance)" : "Símbolo (Yahoo Finance)"}
                  placeholder={type === "CRYPTO" ? "BTC, ETH, SOL…" : "AAPL, VWCE.DE, MSFT…"}
                  value={symbol}
                  onChange={(e) => {
                    setSymbol(e.target.value.toUpperCase());
                    setResolved(null);
                  }}
                  onBlur={() => {
                    if (symbol.trim() && !resolved) resolveSymbol(symbol);
                  }}
                  required
                />
                {type !== "CRYPTO" && searching && <p className="mt-1 text-[12px] text-faint">Buscando…</p>}
                {type !== "CRYPTO" && hits && hits.length > 0 && !resolved && (
                  <div className="mt-2 overflow-hidden rounded-xl border border-border">
                    {hits.map((h) => (
                      <button
                        type="button"
                        key={h.symbol}
                        onClick={() => {
                          setSymbol(h.symbol);
                          setName(h.name);
                          resolveSymbol(h.symbol);
                        }}
                        className="flex w-full items-center justify-between gap-2 border-b border-border-soft bg-surface-2 px-3 py-2 text-left text-[13px] last:border-0 hover:bg-surface"
                      >
                        <span className="min-w-0">
                          <span className="tnum font-semibold">{h.symbol}</span>
                          <span className="block truncate text-[11.5px] text-muted">{h.name}</span>
                        </span>
                        <span className="shrink-0 text-[10.5px] text-faint">{h.exchange ?? h.type}</span>
                      </button>
                    ))}
                  </div>
                )}
                {type === "CRYPTO" && !resolved && (
                  <p className="mt-1 text-[12px] text-faint">Se buscará el par en EUR en Binance.</p>
                )}
              </div>
              {resolving && (
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <Spinner className="h-4 w-4" /> Consultando precio…
                </div>
              )}
              {resolved && (
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold">{resolved.name || name || resolved.symbol}</p>
                    <p className="text-[11.5px] text-muted">cotiza en {resolved.currency}</p>
                  </div>
                  {resolved.price != null && (
                    <p className="tnum shrink-0 text-[14px] font-bold text-accent">{formatEUR(resolved.price, { decimals: 4 })}</p>
                  )}
                </div>
              )}
            </>
          )}

          <Input
            label={type === "REAL_ESTATE" ? "Nombre del inmueble" : type === "LOAN" ? "Nombre del préstamo" : "Nombre"}
            placeholder={
              type === "REAL_ESTATE"
                ? "Piso en Madrid"
                : type === "LOAN"
                  ? "Hipoteca"
                  : type === "CASH"
                    ? "Cuenta corriente"
                    : "Bitcoin"
            }
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          {type === "LOAN" ? (
            <Input
              label="Principal pendiente (€)"
              placeholder="180000"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              hint="Lo que aún debes, sin contar intereses futuros"
            />
          ) : type === "CASH" ? (
            <Input
              label="Cantidad (€)"
              placeholder="5000"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          ) : type === "REAL_ESTATE" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Precio de compra (€)"
                placeholder="250000"
                inputMode="decimal"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                required
              />
              <Input
                label="Valor de tasación (€)"
                placeholder="290000"
                inputMode="decimal"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                hint="Opcional: valor actual estimado"
              />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={type === "CRYPTO" ? "Cantidad (BTC, ETH…)" : "Cantidad (títulos/participaciones)"}
                placeholder="0.5"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              <Input
                label="Precio de compra (€/unidad)"
                placeholder="auto"
                inputMode="decimal"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                hint={resolved?.price != null ? `Precio actual: ${formatEUR(resolved.price, { decimals: 4 })}` : "Vacío = precio actual"}
              />
            </div>
          )}

          {type !== "LOAN" && (
            <Input
              label="Fecha de adquisición"
              type="datetime-local"
              value={date}
              max={todayISO()}
              onChange={(e) => setDate(e.target.value)}
            />
          )}

          <Input label="Nota (opcional)" placeholder="" value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} />

          {error && (
            <p className="rounded-xl border border-down/30 bg-down/10 px-3.5 py-2.5 text-[13px] text-down">{error}</p>
          )}

          <div className="flex gap-3 pt-1">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setStep(1)}>
              Atrás
            </Button>
            <Button type="submit" className="flex-[2]" loading={saving} disabled={!canSubmit}>
              Añadir a la cartera
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
