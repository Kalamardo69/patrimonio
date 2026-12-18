# Patrimonio — tu cartera de inversiones en GitHub Pages

Rastreador de patrimonio **100% estático**: funciona en GitHub Pages sin servidor, sin base de datos y sin cuentas. Sigue cripto, acciones, ETFs, fondos, inmobiliario, préstamos y efectivo con precios en vivo y una interfaz idéntica a la versión completa.

## Cómo publicarlo (5 pasos, sin comandos)

1. Crea un repositorio en GitHub llamado **exactamente `patrimonio`** (el nombre importa: la web está construida para servirse en `https://tuusuario.github.io/patrimonio/`).
2. Sube a ese repositorio **todos los archivos de este paquete** (botón *Add file → Upload files*, arrastra la carpeta descomprimida completa — incluida la carpeta `docs/` tal cual).
3. En el repositorio: **Settings → Pages**.
4. En *Build and deployment → Source* elige **Deploy from a branch** → rama **`main`** → carpeta **`/docs`** → **Save**.
5. Espera 1-2 minutos. Tu web estará en:

```
https://TU-USUARIO.github.io/patrimonio/
```

> **¿Tu repo no se llama `patrimonio`?** La web dejaría de cargar (las rutas internas apuntan a `/patrimonio/`). Dos opciones: renombra el repo a `patrimonio`, o pide una versión reconstruida para otro nombre. Para un repo de usuario (`TU-USUARIO.github.io`) también haría falta una versión sin subruta.

## Qué incluye

- **Panel Resumen**: patrimonio neto, P&L del día y total, gráfico de evolución con rangos (1S a 1A), donut de asignación por clase de activo y top posiciones.
- **Activos**: lista agrupada por clase con precio en vivo (flash verde/rojo al cambiar), búsqueda y detalle por activo con gráfico de precio e historial de movimientos.
- **Movimientos**: registro de compras, ventas, rentas/dividendos, tasaciones y cuotas de préstamo, con filtro por tipo.
- **Ajustes**: cartera de ejemplo con un clic, exportar/importar copia de seguridad y borrado de datos.
- **PWA**: en iPhone (Safari → Compartir → Añadir a pantalla de inicio) y en PC (Chrome/Edge → Instalar aplicación) se abre como una app propia, a pantalla completa.

## Cómo funcionan los datos

- Tus activos y movimientos se guardan **solo en tu navegador** (localStorage). No hay registro ni inicio de sesión, y nadie más puede ver tu cartera.
- Consecuencia: **cada dispositivo tiene sus propios datos**. Para pasar tu cartera del PC al iPhone (o al revés), usa **Ajustes → Exportar copia** en el origen y **Importar copia** en el destino. Es un archivo JSON pequeño.
- Los datos de ejemplo no vienen instalados: si quieres ver la app poblada antes de meter tus datos, pulsa *Cargar cartera de ejemplo* (y luego puedes borrarla o reemplazarla).

## Precios en vivo

- **Cripto** (BTC, ETH, SOL…): directo de Binance en EUR, cada 10 segundos. Funciona siempre que el navegador tenga internet.
- **Acciones, ETFs y fondos**: Yahoo Finance a través de proxies CORS públicos (con reintentos automáticos en cadena). Si tu red (por ejemplo, una red corporativa) los bloquea, esos activos muestran su último precio conocido o el precio de coste, y lo actualizan en cuanto haya conexión.
- **Tipo de cambio USD/EUR**: Banco Central Europeo (Frankfurter).
- Inmobiliario y préstamos se valoran manualmente (tasaciones y cuotas).

## Estructura del paquete

```
docs/            ← LA WEB YA CONSTRUIDA. Esto es lo que GitHub Pages sirve
  .nojekyll      ← necesario (impide que GitHub ignore las carpetas que empiezan por _)
  index.html, panel/..., _next/...
app/ components/ lib/ public/   ← código fuente (para editar/reconstruir)
package.json, next.config.ts, tsconfig.json
```

Si solo quieres la web funcionando, sube **todo** y no toques nada: `docs/` ya está compilado.

## Editar y reconstruir (opcional, para desarrolladores)

Requisitos: Node.js 20+.

```bash
npm install
npm run build      # genera out/
# copia el contenido de out/ a docs/ (incluida la carpeta oculta si la hubiera)
```

Cualquier cambio de contenido requiere reconstruir y volver a subir `docs/`.

## Notas

- Proyecto personal sin backend: no envía tus datos a ningún servidor; las únicas peticiones externas son las de precios (Binance, Yahoo Finance vía proxy y Frankfurter).
- La versión completa con cuentas, sincronización multiusuario y base de datos existe como proyecto Next.js con servidor; esta es su adaptación estática para GitHub Pages.
