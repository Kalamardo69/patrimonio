# Patrimonio — tu cartera de inversiones

App web personal para seguir todo tu patrimonio: criptomonedas, acciones, ETFs, fondos, inmobiliario, efectivo y préstamos, con precios en vivo y gráficas. Funciona 100 % en el navegador: sin servidor, sin registro y tus datos nunca salen de tu dispositivo.

**Web:** https://kalamardo69.github.io/patrimonio/

## Cómo está montado este repositorio

GitHub Pages publica la rama `main` con la web ya construida en la **raíz** del repositorio:

| Qué | Para qué |
| --- | --- |
| `index.html`, `_next/`, `panel/`, `404.html`, iconos | La web ya construida (lo que se publica) |
| `.nojekyll` | Impide que GitHub ignore carpetas que empiezan por `_` (como `_next`). **No lo borres ni lo dejes de subir.** |
| `app/`, `components/`, `lib/`, `public/`, `package.json`… | El código fuente editable (Next.js 16, React 19, Tailwind 4) |

## Tus datos

- Se guardan en el navegador de cada dispositivo: PC y iPhone **no** comparten datos automáticamente.
- Para pasarlos de un lado a otro o hacer copia de seguridad: en la app, **Ajustes → Exportar** (descarga un JSON) y luego **Importar** en el otro dispositivo.
- Precios: cripto directo de Binance; acciones y ETFs vía proxies públicos con reintento automático. Si un feed falla, la app conserva el último precio conocido.

## Actualizar la web tras editar el código

Requiere Node.js 20 o superior:

```bash
npm install
npm run build     # genera la web en out/
```

Después, sube el contenido de `out/` a la raíz del repositorio (respetando el `.nojekyll`) y GitHub Pages la republicará solo en 1–2 minutos.
