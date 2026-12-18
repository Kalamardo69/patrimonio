import { z } from "zod";

export const ASSET_TYPES = ["CRYPTO", "STOCK", "ETF", "FUND", "REAL_ESTATE", "LOAN", "CASH"] as const;
export type AssetTypeValue = (typeof ASSET_TYPES)[number];
export type AssetType = AssetTypeValue;

export const TX_KINDS = ["BUY", "SELL", "INCOME", "VALUATION", "PAYMENT"] as const;
export type TxKindValue = (typeof TX_KINDS)[number];

export const ASSET_TYPE_LABELS: Record<AssetTypeValue, string> = {
  CRYPTO: "Cripto",
  STOCK: "Acciones",
  ETF: "ETFs",
  FUND: "Fondos",
  REAL_ESTATE: "Inmobiliario",
  LOAN: "Préstamos",
  CASH: "Efectivo",
};

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Mínimo 2 caracteres").max(60),
  email: z.string().trim().toLowerCase().email("Email no válido"),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email no válido"),
  password: z.string().min(1, "Introduce la contraseña"),
});

const numberOrString = z.union([z.number(), z.string()]).transform((v) => {
  if (typeof v === "number") return v;
  const normalized = v.trim().replace(/\s/g, "").replace(",", ".");
  const n = Number(normalized);
  if (Number.isNaN(n)) throw new Error("Número no válido");
  return n;
});

export const createAssetSchema = z
  .object({
    type: z.enum(ASSET_TYPES),
    name: z.string().trim().min(1, "Ponle un nombre").max(80),
    symbol: z
      .string()
      .trim()
      .max(20)
      .transform((s) => (s ? s.trim().toUpperCase() : undefined))
      .optional(),
    quantity: numberOrString.refine((v) => v > 0, "Debe ser mayor que 0"),
    unitPrice: numberOrString.refine((v) => v >= 0, "Debe ser 0 o más").optional(),
    currentValue: numberOrString.refine((v) => v >= 0, "Debe ser 0 o más").optional(),
    currency: z.enum(["EUR", "USD"]).default("EUR"),
    note: z.string().trim().max(280).optional(),
    date: z.string().datetime().optional(),
  })
  .superRefine((data, ctx) => {
    const needsSymbol = data.type === "CRYPTO" || data.type === "STOCK" || data.type === "ETF" || data.type === "FUND";
    if (needsSymbol && !data.symbol) {
      ctx.addIssue({
        code: "custom",
        path: ["symbol"],
        message: "Indica el símbolo (p. ej. BTC, AAPL, VWCE.DE)",
      });
    }
  });

export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export const createTxSchema = z
  .object({
    assetId: z.string().min(1),
    kind: z.enum(TX_KINDS),
    date: z.string().datetime(),
    quantity: numberOrString.optional(),
    unitPrice: numberOrString.optional(),
    fees: numberOrString.optional(),
    amount: numberOrString.optional(),
    interest: numberOrString.optional(),
    note: z.string().trim().max(280).optional(),
  })
  .superRefine((data, ctx) => {
    const needPrice = data.kind === "BUY" || data.kind === "SELL";
    if (needPrice) {
      if (data.quantity === undefined || !(data.quantity > 0)) {
        ctx.addIssue({ code: "custom", path: ["quantity"], message: "Indica la cantidad" });
      }
    }
    if (data.kind === "INCOME" && (data.amount === undefined || !(data.amount > 0))) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Indica el importe" });
    }
    if (data.kind === "VALUATION" && (data.amount === undefined || !(data.amount > 0))) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Indica el valor de tasación" });
    }
    if (data.kind === "PAYMENT") {
      if (data.amount === undefined || !(data.amount > 0)) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "Indica la cuota mensual" });
      }
      if (data.interest !== undefined && data.amount !== undefined && (data.interest < 0 || data.interest > data.amount)) {
        ctx.addIssue({ code: "custom", path: ["interest"], message: "El interés debe estar entre 0 y la cuota" });
      }
    }
  });

export type CreateTxInput = z.infer<typeof createTxSchema>;
