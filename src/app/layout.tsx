import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { eventoActivo, leerFestival, logoActual } from "@/lib/festival-datos";
export const dynamic = "force-dynamic";

// Nace con el HTML de la página, antes de que exista cualquier componente: un
// móvil lento tarda varios segundos en hidratar el reproductor y los toques
// dados antes de ese momento se perdían (el botón no escuchaba todavía). Este
// guion los anota en cuanto pasan; el reproductor los recoge al montar y
// arranca solo. También reanuda el AudioContext de la página dentro del gesto,
// que es la única forma de que iOS lo deje sonar más tarde.
const TOQUE_TEMPRANO = `(function(){
  try {
    var CLAVE = "fugatti-toque-temprano";
    var pulsar = function () {
      try {
        localStorage.setItem(CLAVE, String(Date.now()));
      } catch (e) {}
      try {
        var audio = window.__fugattiRadioAudio;
        if (!audio) {
          audio = new Audio();
          window.__fugattiRadioAudio = audio;
          var silencio = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
          audio.src = silencio;
          try {
            var reproduccion = audio.play();
            if (reproduccion && typeof reproduccion.then === "function") {
              reproduccion.then(function () {
                if (audio.getAttribute("src") === silencio) audio.pause();
              }, function () {});
            }
          } catch (e) {}
        }
      } catch (e) {}
      try {
        var AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          var ctx = window.__fugattiAudioContext;
          if (!ctx) {
            ctx = new AudioContext();
            window.__fugattiAudioContext = ctx;
          }
          if (ctx.state === "suspended") ctx.resume();
        }
      } catch (e) {}
    };
    var dentro = function (nodo) {
      for (; nodo && nodo !== document; nodo = nodo.parentElement) {
        if (nodo.classList && (nodo.classList.contains("fugatti-cta") || nodo.classList.contains("fugatti-tarjeta"))) return true;
      }
      return false;
    };
    document.addEventListener("click", function (e) { if (dentro(e.target)) pulsar(); }, true);
    document.addEventListener("touchend", function (e) { if (dentro(e.target)) pulsar(); }, true);
    document.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && dentro(e.target)) pulsar(); }, true);
  } catch (e) {}
})();`;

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

  const imagen = logo.startsWith("http") ? logo : `${base}${logo}`;
  const titulo = `Radio ${f.nombre} · ${f.subtitulo}`;
  const descripcion =
    `La radio del Festival ${f.nombre}: música y arte en una sola señal. ` +
    `${f.fechas} · ${f.lugar}, ${f.ciudad}.` +
    (eventoActivo(f)
      ? ` Boletos ${f.fase} disponibles.`
      : ` ${f.mensajeSinEvento}.`);

  return {
    metadataBase: new URL(base),
    title: titulo,
    description: descripcion,
    applicationName: f.nombre,

    openGraph: {
      title: titulo,
      description: `${f.subtitulo}. ${f.fechas} · ${f.lugar}, ${f.ciudad}.`,
      siteName: f.nombre,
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
        <script dangerouslySetInnerHTML={{ __html: TOQUE_TEMPRANO }} />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
