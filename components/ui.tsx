"use client";

import { ReactNode, useEffect, useRef } from "react";
import { X, Loader2 } from "lucide-react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-border bg-surface/80 backdrop-blur-sm shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

export function Button({ variant = "primary", size = "md", loading, className = "", children, ...props }: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none select-none";
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-[15px]" };
  const variants = {
    primary: "bg-accent text-[#06251a] hover:brightness-110 active:scale-[0.98] font-semibold",
    secondary: "bg-surface-2 text-foreground border border-border hover:border-[#2a3442] active:scale-[0.98]",
    ghost: "text-muted hover:text-foreground hover:bg-surface-2",
    danger: "bg-down/15 text-down border border-down/30 hover:bg-down/25",
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 size={15} className="animate-spin" />}
      {children}
    </button>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string };

export function Input({ label, hint, error, className = "", ...props }: InputProps) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      <input
        className={`h-11 w-full rounded-xl border bg-surface-2 px-3.5 text-[15px] text-foreground placeholder:text-faint outline-none transition-colors focus:border-accent/60 ${
          error ? "border-down/60" : "border-border"
        } ${className}`}
        {...props}
      />
      {(hint || error) && (
        <span className={`mt-1 block text-[12px] ${error ? "text-down" : "text-faint"}`}>{error ?? hint}</span>
      )}
    </label>
  );
}

export function Select({
  label,
  children,
  className = "",
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      <select
        className={`h-11 w-full appearance-none rounded-xl border border-border bg-surface-2 px-3.5 text-[15px] text-foreground outline-none transition-colors focus:border-accent/60 ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: "neutral" | "up" | "down" | "accent";
  className?: string;
}) {
  const tones = {
    neutral: "bg-surface-2 text-muted border-border",
    up: "bg-up/10 text-up border-up/25",
    down: "bg-down/10 text-down border-down/25",
    accent: "bg-accent-soft text-accent border-accent/25",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent">
      <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-accent" />
      EN VIVO
    </span>
  );
}

export function Change({ value, pct, className = "" }: { value: number | null; pct?: number | null; className?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className={`text-faint ${className}`}>—</span>;
  const up = value > 0.005;
  const down = value < -0.005;
  const pctStr =
    pct !== null && pct !== undefined && Number.isFinite(pct) ? ` (${pct > 0 ? "+" : ""}${pct.toFixed(2)} %)` : "";
  if (!up && !down) {
    return (
      <span className={`tnum font-semibold text-faint ${className}`}>
        {value.toLocaleString("es-ES", { style: "currency", currency: "EUR" })}
        {pctStr}
      </span>
    );
  }
  return (
    <span className={`tnum font-semibold ${up ? "text-up" : "text-down"} ${className}`}>
      {up ? "▲" : "▼"} {Math.abs(value).toLocaleString("es-ES", { style: "currency", currency: "EUR" })}
      {pctStr}
    </span>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`animate-spin text-muted ${className}`} size={20} />;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={`modal-in max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 pb-8 sm:rounded-3xl sm:pb-5 ${
          wide ? "sm:max-w-2xl" : "sm:max-w-md"
        } safe-bottom`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-2 text-muted">
        {icon}
      </div>
      <div>
        <p className="font-semibold">{title}</p>
        {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex rounded-xl border border-border bg-surface-2 p-1 ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1 text-[13px] font-semibold transition-all ${
            value === o.value ? "bg-accent/15 text-accent" : "text-muted hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
