"use client";

import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Copy, Instagram, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { mensajeCompartirDe } from "@/lib/festival";
import type { Cancion } from "@/lib/radio";
import { Hoja } from "./Hoja";
import { useFestival } from "./FestivalProvider";

export function HojaCompartir({
  abierto,
  alCerrar,
  alHistoria,
  cancion,
}: {
  abierto: boolean;
  alCerrar: () => void;
  alHistoria: () => void;
  cancion: Cancion | null;
}) {
  const { toast } = useToast();
  const { festival } = useFestival();
  const [estado, setEstado] = useState("");

  const sitio = useSyncExternalStore(
    () => () => {},
    () => festival.sitioUrl || window.location.origin,
    () => festival.sitioUrl || "",
  );

  const suena =
    cancion && cancion.titulo
      ? ` Ahora suena ${cancion.titulo}${cancion.artista ? ` de ${cancion.artista}` : ""}.`
      : "";

  const texto = `${mensajeCompartirDe(festival)}${suena}`;
  const mensaje = sitio ? `${texto}\n${sitio}` : texto;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje);
      setEstado("Mensaje copiado");
      toast({
        title: "Copiado",
        description: "El mensaje ya está en tu portapapeles.",
      });
    } catch {
      setEstado("No se pudo copiar en este navegador");
    }
  }

  async function compartirNativo() {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({
          title: `${festival.nombre} ${festival.subtitulo}`,
          text: texto,
          url: sitio || undefined,
        });
        setEstado("¡Gracias por compartir!");
      } catch {}
    } else {
      setEstado("Compartir nativo no disponible — usa X o Instagram");
    }
  }

  const intent = new URL("https://twitter.com/intent/tweet");
  intent.searchParams.set("text", texto);
  if (sitio) intent.searchParams.set("url", sitio);

  return (
    <Hoja
      id="hojaCompartir"
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Comparte la frecuencia"
      subtitulo={`${festival.nombre} · ${festival.subtitulo}`}
      etiqueta="Compartir el festival"
    >
      <p className="fugatti-compartir-mensaje">{mensaje}</p>

      <div className="fugatti-social-acciones">
        <a
          className="fugatti-accion"
          href={intent.href}
          target="_blank"
          rel="noopener"
        >
          X / Twitter
          <ArrowUpRight aria-hidden="true" />
        </a>
        <button className="fugatti-accion" type="button" onClick={alHistoria}>
          <Instagram aria-hidden="true" />
          Historia de Instagram
        </button>
        <button className="fugatti-accion" type="button" onClick={copiar}>
          <Copy aria-hidden="true" />
          Copiar mensaje
        </button>
        <button
          className="fugatti-accion"
          type="button"
          onClick={compartirNativo}
        >
          <Share2 aria-hidden="true" />
          Más opciones
        </button>
      </div>

      <p className="fugatti-social-estado" role="status">
        {estado}
      </p>
    </Hoja>
  );
}
