"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Briefcase, ArrowLeftRight, Settings } from "lucide-react";
import { useLive } from "@/components/live-provider";

const NAV = [
  { href: "/panel", label: "Resumen", icon: LayoutDashboard },
  { href: "/panel/activos", label: "Activos", icon: Briefcase },
  { href: "/panel/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/panel/ajustes", label: "Ajustes", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { connected } = useLive();

  const isActive = (href: string) => (href === "/panel" ? pathname === href : pathname.startsWith(href));

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-border bg-surface/60 px-4 py-6 backdrop-blur-md lg:flex">
        <Link href="/panel" className="mb-8 flex items-center gap-2.5 px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/patrimonio/icon-192.png" alt="" className="h-9 w-9 rounded-xl" />
          <div>
            <p className="text-[15px] font-bold leading-tight tracking-tight">Patrimonio</p>
            <p className="text-[11px] leading-tight text-faint">cartera local</p>
          </div>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                isActive(item.href)
                  ? "bg-accent-soft text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              <item.icon size={17} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-1 border-t border-border-soft pt-4">
          <div className="flex items-center gap-2 px-3.5 pb-2 text-[11px] text-faint">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? "live-dot bg-accent" : "bg-down"}`}
            />
            {connected ? "Conexión en vivo activa" : "Reconectando…"}
          </div>
        </div>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1 lg:pl-[232px]">
        {/* Mobile top bar */}
        <header className="safe-top sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/85 px-4 pb-3 pt-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/patrimonio/icon-192.png" alt="" className="h-7 w-7 rounded-lg" />
            <span className="text-[15px] font-bold tracking-tight">Patrimonio</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? "live-dot bg-accent" : "bg-down"}`}
            />
            <span className="text-[11px] font-medium text-faint">{connected ? "en vivo" : "…"}</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">{children}</main>

        {/* Mobile bottom nav */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 backdrop-blur-xl lg:hidden">
          <div className="grid grid-cols-4">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition-colors ${
                  isActive(item.href) ? "text-accent" : "text-faint"
                }`}
              >
                <item.icon size={21} strokeWidth={isActive(item.href) ? 2.2 : 1.8} />
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
