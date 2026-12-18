import type { AssetType } from "@/lib/validation";
import {
  Bitcoin,
  TrendingUp,
  BarChart3,
  Landmark,
  Home,
  HandCoins,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const TYPE_META: Record<AssetType, { label: string; color: string; Icon: LucideIcon }> = {
  CRYPTO: { label: "Cripto", color: "#f59e0b", Icon: Bitcoin },
  STOCK: { label: "Acciones", color: "#3b82f6", Icon: TrendingUp },
  ETF: { label: "ETFs", color: "#8b5cf6", Icon: BarChart3 },
  FUND: { label: "Fondos", color: "#ec4899", Icon: Landmark },
  REAL_ESTATE: { label: "Inmobiliario", color: "#14b8a6", Icon: Home },
  LOAN: { label: "Préstamos", color: "#f43f5e", Icon: HandCoins },
  CASH: { label: "Efectivo", color: "#94a3b8", Icon: Wallet },
};

export const TX_META: Record<string, { label: string; sign: string }> = {
  BUY: { label: "Compra", sign: "+" },
  SELL: { label: "Venta", sign: "−" },
  INCOME: { label: "Renta", sign: "+" },
  VALUATION: { label: "Tasación", sign: "" },
  PAYMENT: { label: "Cuota", sign: "−" },
};
