"use client";

import { useRef, useState } from "react";
import { Sparkles, ShieldCheck, RefreshCw, Smartphone, Download, Upload, Trash2 } from "lucide-react";
import { useLive } from "@/components/live-provider";
import { Button, Card } from "@/components/ui";
import * as store from "@/lib/store";

export default function AjustesPage() {
  const { refresh } = useLive();
  const [demoLoading, setDemoLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function loadDemo() {
    if (!confirm("Esto reemplazará tu cartera actual por datos de ejemplo. ¿Continuar?")) return;
    setDemoLoading(true);
    try {
      store.loadDemo();
      await refresh();
    } finally {
      setDemoLoading(false);
    }
  }

  function exportData() {
    try {
      const json = store.exportPortfolio();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `patrimonio-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage("Copia de seguridad descargada. Guárdala para transferir tu cartera a otro dispositivo.");
    } catch {
      setMessage("No se pudo generar la copia de seguridad.");
    }
  }

  async function importData(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = store.importPortfolio(text);
      if (result.ok) {
        await refresh();
        setMessage(`Cartera importada: ${result.assets} activos restaurados.`);
      } else {
        setMessage(result.error);
      }
    } catch {
      setMessage("No se pudo leer el archivo.");
    } finally {
      e.target.value = "";
    }
  }

  async function clearData() {
    if (!confirm("¿Borrar TODOS tus activos y movimientos? Esta acción no se puede deshacer. (Antes puedes exportar una copia de seguridad.)")) return;
    setClearing(true);
    try {
      store.clearAll();
      await refresh();
      setMessage("Datos borrados.");
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="fade-in max-w-2xl space-y-5">
      <h1 className="text-[22px] font-bold tracking-tight">Ajustes</h1>

      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-accent">
            <Smartphone size={17} />
          </span>
          <div>
            <p className="text-[14.5px] font-bold">Instalar como app</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              <strong>iPhone/iPad (iOS):</strong> abre este sitio en Safari → botón <em>Compartir</em> → <em>Añadir a pantalla de inicio</em>.{" "}
              <strong>PC (Windows/Mac):</strong> en Chrome/Edge, menú → <em>Instalar aplicación</em>; o créala directamente desde la barra de direcciones.
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-accent">
            <ShieldCheck size={17} />
          </span>
          <div>
            <p className="text-[14.5px] font-bold">Privacidad y seguridad</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Tus datos se guardan <strong>solo en este navegador</strong> (localStorage): no hay registro, ni
              contraseñas, ni servidores que almacenen tu cartera. Nadie más puede verla. Contrapartida: PC e
              iPhone no comparten datos automáticamente — usa <em>Exportar</em> e <em>Importar</em> para
              transferir la cartera entre dispositivos.
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3 p-5">
        <p className="text-[14.5px] font-bold">Datos</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={loadDemo} loading={demoLoading}>
            <Sparkles size={15} /> Cargar cartera de ejemplo
          </Button>
          <Button variant="secondary" onClick={() => refresh()}>
            <RefreshCw size={15} /> Refrescar cartera
          </Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={exportData}>
            <Download size={15} /> Exportar copia
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Importar copia
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={importData} />
        </div>
        {message && <p className="text-[13px] font-medium text-accent">{message}</p>}
        <p className="text-[12px] leading-relaxed text-faint">
          Fuentes de datos: Binance (cripto, directo en EUR), Yahoo Finance (acciones, ETFs y fondos, vía proxy
          público), tipo de cambio del BCE (Frankfurter). Inmobiliario y préstamos se actualizan manualmente.
        </p>
      </Card>

      <Card className="p-5">
        <Button variant="danger" className="w-full" onClick={clearData} loading={clearing}>
          <Trash2 size={16} /> Borrar todos mis datos
        </Button>
      </Card>
    </div>
  );
}
