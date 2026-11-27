"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  cargarImagen,
  dibujarDifuminada,
  rutaRedondeada,
  textoAjustado,
} from "@/lib/lienzo";
import { mensajeCompartirDe } from "@/lib/festival";
import { type Cancion } from "@/lib/radio";
import { Hoja } from "./Hoja";
import { logoDeRadio, useFestival } from "./FestivalProvider";

function dibujarPortada(
  ctx: CanvasRenderingContext2D,
  imagen: HTMLImageElement,
  x: number,
  y: number,
  ancho: number,
  alto: number,
) {
  const escala = Math.min(ancho / imagen.width, alto / imagen.height);
  const w = imagen.width * escala;
  const h = imagen.height * escala;
  ctx.fillStyle = "#26262a";
  ctx.fillRect(x, y, ancho, alto);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(imagen, x + (ancho - w) / 2, y + (alto - h) / 2, w, h);
}

export function HojaHistoria({
  abierto,
  alCerrar,
  cancion,
}: {
  abierto: boolean;
  alCerrar: () => void;
  cancion: Cancion | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();
  const { festival } = useFestival();
  const [lista, setLista] = useState(false);

  const sitioConfigurado =
    festival.sitioUrl ||
    (typeof window !== "undefined" ? window.location.origin : "");

  const dibujar = useCallback(
    async (miTurno: () => boolean) => {
      const canvas = canvasRef.current;
      if (!canvas || !miTurno()) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = 1080;
      const H = 1920;
      const CREMA = "#ffffff";
      const ROJO_VIVO = "#ff453a";

      const familia = `system-ui, ui-rounded, "SF Pro Rounded", "Segoe UI", Roboto, sans-serif`;

      const alAire = !!(cancion && cancion.titulo);

      ctx.clearRect(0, 0, W, H);

      ctx.fillStyle = "#131314";
      ctx.fillRect(0, 0, W, H);
      const portada =
        alAire && miTurno() ? await cargarImagen(cancion?.portada ?? "") : null;
      if (portada) {
        dibujarDifuminada(ctx, portada, -140, -140, W + 280, H + 280);
        ctx.fillStyle = "rgba(10, 10, 12, 0.42)";
        ctx.fillRect(0, 0, W, H);
      }

      const logo = miTurno() ? await cargarImagen(logoDeRadio(festival)) : null;

      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";

      ctx.fillStyle = alAire ? ROJO_VIVO : "#c2c2c4";
      ctx.beginPath();
      ctx.arc(104, 160, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 30px ${familia}`;
      ctx.fillText(alAire ? "EN VIVO" : "TU FRECUENCIA", 128, 172);

      const marca = (festival.nombre || "Fugatti")
        .replace(/^(radio|raddio)\s+/i, "")
        .toUpperCase();
      const alturaLogo = 150;
      if (logo) {
        const anchoLogo = Math.min(
          640,
          alturaLogo * (logo.naturalWidth / logo.naturalHeight),
        );
        ctx.drawImage(logo, 90, 250, anchoLogo, alturaLogo);
      }

      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(90, 478);
      ctx.lineTo(990, 478);
      ctx.stroke();

      const imagenCard =
        portada ??
        (miTurno() ? await cargarImagen(logoDeRadio(festival)) : null);
      ctx.save();
      rutaRedondeada(ctx, 120, 570, 840, 840, 24);
      ctx.clip();
      if (imagenCard) {
        dibujarPortada(ctx, imagenCard, 120, 570, 840, 840);
      } else {
        ctx.fillStyle = "#26262a";
        ctx.fillRect(120, 570, 840, 840);
      }
      ctx.restore();

      ctx.fillStyle = "#ffffff";
      textoAjustado(
        ctx,
        alAire ? cancion!.titulo : "Sintoniza la radio",
        120,
        1512,
        840,
        52,
        familia,
        700,
      );
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      textoAjustado(
        ctx,
        alAire ? cancion!.artista || `Radio ${marca}` : `Radio ${marca}`,
        120,
        1580,
        840,
        34,
        familia,
        500,
      );

      ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
      ctx.font = `600 32px ${familia}`;
      ctx.fillText("SINTONIZA", 90, 1710);
      let textoSitio = sitioConfigurado;
      try {
        const u = new URL(textoSitio);
        textoSitio = u.hostname + u.pathname.replace(/\/$/, "");
      } catch {}
      ctx.fillStyle = CREMA;
      textoAjustado(ctx, textoSitio, 90, 1772, 900, 42, familia, 600);

      if (!miTurno()) return;
      setLista(true);
    },
    [cancion, festival, sitioConfigurado],
  );

  useEffect(() => {
    if (!abierto) return;

    setLista(false);
    let vivo = true;
    const miTurno = () => vivo;
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        void dibujar(miTurno);
      }),
    );
    return () => {
      vivo = false;
      cancelAnimationFrame(raf);
    };
  }, [abierto, dibujar]);

  function nombreArchivo() {
    return `${festival.nombre.toLowerCase()}-${festival.edicion.replace(" ", "-").toLowerCase()}-historia.png`;
  }

  function guardar() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreArchivo();
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  async function compartirImagen() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof navigator !== "undefined" && "canShare" in navigator) {
      const blob = await new Promise<Blob | null>((r) =>
        canvas.toBlob(r, "image/png"),
      );
      if (!blob) return;
      const archivo = new File([blob], nombreArchivo(), { type: "image/png" });
      if (navigator.canShare({ files: [archivo] })) {
        try {
          const suena =
            cancion && cancion.titulo
              ? ` Ahora suena ${cancion.titulo}${cancion.artista ? ` de ${cancion.artista}` : ""}.`
              : "";
          await navigator.share({
            files: [archivo],
            title: `${festival.nombre} ${festival.subtitulo}`.trim(),
            text: `${mensajeCompartirDe(festival)}${suena} ${sitioConfigurado}`.trim(),
          });
          return;
        } catch {}
      }
    }
    toast({
      title: "Compartir no disponible",
      description: "Guarda la imagen y súbela a tu historia.",
    });
  }

  return (
    <Hoja
      id="hojaHistoria"
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Historia de Instagram"
      subtitulo={`${festival.titulo} · ${festival.fechas}`}
      etiqueta="Generador de historia de Instagram"
      pie={
        <div className="fugatti-historia-acciones">
          <button
            className="fugatti-accion"
            type="button"
            onClick={guardar}
            disabled={!lista}
          >
            <Download aria-hidden="true" />
            Guardar
          </button>
          <button
            className="fugatti-accion fugatti-accion-destacada"
            type="button"
            onClick={compartirImagen}
            disabled={!lista}
          >
            <Share2 aria-hidden="true" />
            Compartir
          </button>
        </div>
      }
    >
      <div className="fugatti-historia-vista">
        <canvas
          ref={canvasRef}
          width={1080}
          height={1920}
          role="img"
          aria-label={
            cancion && cancion.titulo
              ? `Historia de Instagram: Ahora suena ${cancion.titulo}${cancion.artista ? ` de ${cancion.artista}` : ""} en Radio ${festival.nombre}`
              : `Historia de Instagram del Festival ${festival.nombre}: ${festival.fechas}, ${festival.lugar}, ${festival.ciudad}`
          }
        />
      </div>
      {!lista ? (
        <p className="fugatti-social-estado" role="status">
          Dibujando la historia…
        </p>
      ) : null}
    </Hoja>
  );
}
