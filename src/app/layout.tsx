import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { eventoActivo, leerFestival, logoActual } from "@/lib/festival-datos";
export const dynamic = "force-dynamic";

async function urlBase(): Promise<string> {
  const festival = leerFestival();
  if (festival.sitioUrl) return festival.sitioUrl.replace(/\/+$/, "");
  const cabeceras = await headers();
  const host =
    cabeceras.get("x-forwarded-host") ??
    cabeceras.get("host") ??
    "127.0.0.1:3000";
  const proto = cabeceras.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const f = leerFestival();
  const base = await urlBase();
  const logo = logoActual(f);
  const nombreMarca = f.nombre.replace(/^(?:radio|raddio)\s+/i, "").trim() || "Fugatti";

  const imagen = logo.startsWith("http") ? logo : `${base}${logo}`;
  const titulo = `Radio ${nombreMarca} · ${f.subtitulo}`;
  const descripcion =
    `La radio del Festival ${nombreMarca}: música y arte en una sola señal. ` +
    `${f.fechas} · ${f.lugar}, ${f.ciudad}.` +
    (eventoActivo(f)
      ? ` Boletos ${f.fase} disponibles.`
      : ` ${f.mensajeSinEvento}.`);

  return {
    metadataBase: new URL(base),
    title: titulo,
    description: descripcion,
    applicationName: nombreMarca,

    openGraph: {
      title: titulo,
      description: `${f.subtitulo}. ${f.fechas} · ${f.lugar}, ${f.ciudad}.`,
      siteName: nombreMarca,
      type: "website",

      ...(logo ? { images: [imagen] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: titulo,
      description: `${f.subtitulo}. ${f.fechas} · ${f.lugar}, ${f.ciudad}.`,
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: "#1d1d1d",
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
