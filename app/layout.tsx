import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Patrimonio — Rastreador de inversiones",
    template: "%s · Patrimonio",
  },
  description:
    "Sigue tu cartera completa en tiempo real: criptomonedas, acciones, ETFs, fondos, inmobiliario y préstamos.",
  manifest: "/patrimonio/manifest.json",
  applicationName: "Patrimonio",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Patrimonio",
  },
  icons: {
    icon: [
      { url: "/patrimonio/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/patrimonio/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/patrimonio/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0f14",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
