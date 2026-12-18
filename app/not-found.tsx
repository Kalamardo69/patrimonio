import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/patrimonio/icon-192.png" alt="" className="h-14 w-14 rounded-2xl" />
      <h1 className="text-2xl font-bold tracking-tight">Página no encontrada</h1>
      <p className="max-w-sm text-sm text-muted">El enlace al que has intentado llegar no existe.</p>
      <Link
        href="/panel"
        className="mt-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-[#06251a] transition hover:brightness-110"
      >
        Volver al resumen
      </Link>
    </main>
  );
}
