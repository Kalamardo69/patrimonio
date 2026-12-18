"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TYPE_META } from "@/lib/asset-meta";
import { formatEUR, formatNumber } from "@/lib/format";
import type { AssetType } from "@/lib/validation";

export type HistoryPoint = { date: string; value: number; invested: number };

function dateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(y, m - 1, d));
}

function HistoryTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; dataKey: string }>; label?: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const value = payload.find((p) => p.dataKey === "value")?.value ?? 0;
  const invested = payload.find((p) => p.dataKey === "invested")?.value ?? 0;
  const pnl = value - invested;
  return (
    <div className="rounded-xl border border-border bg-surface-2/95 px-3.5 py-2.5 shadow-xl backdrop-blur">
      <p className="mb-1 text-[11px] font-semibold text-faint">{typeof label === "string" ? dateLabel(label) : ""}</p>
      <p className="tnum text-[14px] font-bold">{formatEUR(value)}</p>
      <p className="tnum text-[11.5px] text-muted">Aportado: {formatEUR(invested)}</p>
      <p className={`tnum text-[11.5px] font-semibold ${pnl >= 0 ? "text-up" : "text-down"}`}>
        {pnl >= 0 ? "+" : ""}
        {formatEUR(pnl)}
      </p>
    </div>
  );
}

export function PortfolioHistoryChart({ data, height = 260 }: { data: HistoryPoint[]; height?: number }) {
  const chartData = useMemo(
    () =>
      data.map((p) => ({
        ...p,
        label: dateLabel(p.date),
      })),
    [data]
  );
  if (chartData.length < 2) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-faint">
        Aún no hay datos suficientes para dibujar la evolución.
      </div>
    );
  }
  const min = Math.min(...chartData.map((p) => p.value));
  const max = Math.max(...chartData.map((p) => p.value));
  const pad = (max - min) * 0.25 || max * 0.02;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={chartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
        <defs>
          <linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="0" vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={52} />
        <YAxis
          domain={[Math.max(0, min - pad), max + pad * 0.6]}
          tickLine={false}
          axisLine={false}
          width={58}
          tickFormatter={(v: number) => formatNumber(v / 1000, 0) + " k€"}
        />
        <Tooltip content={<HistoryTooltip />} />
        <Area
          type="monotone"
          dataKey="value"
          stroke="#10b981"
          strokeWidth={2}
          fill="url(#valueFill)"
          dot={false}
          activeDot={{ r: 4, fill: "#10b981", stroke: "#0b0f14", strokeWidth: 2 }}
        />
        <Line
          type="monotone"
          dataKey="invested"
          stroke="#5c6773"
          strokeWidth={1.5}
          strokeDasharray="5 5"
          dot={false}
          activeDot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function AllocTooltip({ active, payload }: { active?: boolean; payload?: Array<{ name?: string; value?: number; payload?: { type: AssetType; pct?: number | null } }> }) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0];
  const meta = p.payload ? TYPE_META[p.payload.type] : null;
  return (
    <div className="rounded-xl border border-border bg-surface-2/95 px-3 py-2 shadow-xl backdrop-blur">
      <p className="text-[12px] font-semibold" style={{ color: meta?.color }}>
        {meta?.label ?? p.name}
      </p>
      <p className="tnum text-[13px] font-bold">{formatEUR(p.value ?? 0)}</p>
      {p.payload?.pct != null && <p className="tnum text-[11px] text-muted">{formatNumber(p.payload.pct, 1)} %</p>}
    </div>
  );
}

export function AllocationDonut({
  data,
  height = 240,
}: {
  data: { type: AssetType; value: number; pct: number | null }[];
  height?: number;
}) {
  const total = data.reduce((a, b) => a + b.value, 0);
  if (total <= 0) {
    return <div className="flex h-[240px] items-center justify-center text-sm text-faint">Sin activos que asignar</div>;
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="type"
          innerRadius="62%"
          outerRadius="86%"
          paddingAngle={3}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.type} fill={TYPE_META[entry.type].color} />
          ))}
        </Pie>
        <Tooltip content={<AllocTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function AssetPriceChart({
  data,
  color = "#10b981",
  height = 220,
}: {
  data: { date: string; close: number }[];
  color?: string;
  height?: number;
}) {
  const chartData = useMemo(
    () =>
      data.map((p) => ({
        ...p,
        label: dateLabel(p.date),
      })),
    [data]
  );
  if (chartData.length < 2) {
    return <div className="flex h-[220px] items-center justify-center text-sm text-faint">Sin historial disponible</div>;
  }
  const min = Math.min(...chartData.map((p) => p.close));
  const max = Math.max(...chartData.map((p) => p.close));
  const pad = (max - min) * 0.15 || max * 0.05;
  const gid = `assetFill-${color.replace("#", "")}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.26} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="0" vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={52} />
        <YAxis
          domain={[min - pad, max + pad]}
          tickLine={false}
          axisLine={false}
          width={62}
          tickFormatter={(v: number) => formatNumber(v, v >= 1000 ? 0 : 2)}
        />
        <Tooltip
          content={({ active, payload, label }) =>
            active && payload && payload.length > 0 ? (
              <div className="rounded-xl border border-border bg-surface-2/95 px-3 py-2 shadow-xl backdrop-blur">
                <p className="text-[11px] text-faint">{String(label)}</p>
                <p className="tnum text-[13px] font-bold">{formatEUR(payload[0].value as number)}</p>
              </div>
            ) : null
          }
        />
        <Area
          type="monotone"
          dataKey="close"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gid})`}
          dot={false}
          activeDot={{ r: 4, fill: color, stroke: "#0b0f14", strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
