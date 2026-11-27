"use client";

import { ArrowUpRight, MessageCircle } from "lucide-react";
import type { Red } from "@/lib/redes-compartir";
import { urlHref } from "@/lib/redes-compartir";
import { Hoja } from "./Hoja";
import { useFestival } from "./FestivalProvider";

export function HojaBoletos({
  abierto,
  alCerrar,
  redes = [],
}: {
  abierto: boolean;
  alCerrar: () => void;
  redes?: Red[];
}) {
  const { festival, eventoActivo } = useFestival();

  const redMensaje = redes.find(
    (r) => r.icono === "instagram" || r.icono === "whatsapp",
  );

  if (!eventoActivo) {
    return (
      <Hoja
        id="hojaBoletos"
        abierto={abierto}
        alCerrar={alCerrar}
        titulo="Boletos"
        subtitulo={festival.nombre}
        etiqueta="Boletos del festival"
      >
        <div className="fugatti-boletos-fase">
          <span className="fugatti-fase-punto" aria-hidden="true" />
          {festival.mensajeSinEvento}
        </div>
        {festival.textoBoletos ? (
          <p
            className="fugatti-sobre-parrafo"
            style={{ marginTop: 16, textAlign: "center" }}
          >
            {festival.textoBoletos}
          </p>
        ) : null}
      </Hoja>
    );
  }

  return (
    <Hoja
      id="hojaBoletos"
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Boletos"
      subtitulo={[festival.fase, festival.sobreBoletos]
        .filter(Boolean)
        .join(" · ")}
      etiqueta="Boletos del festival"
      pie={
        <>
          <a
            className="fugatti-accion fugatti-accion-destacada"
            href={urlHref(festival.urlBoletos)}
            target="_blank"
            rel="noopener"
          >
            {festival.etiquetaBoletos}
            <ArrowUpRight aria-hidden="true" />
          </a>
          {redMensaje ? (
            <a
              className="fugatti-accion"
              href={urlHref(redMensaje.url)}
              target="_blank"
              rel="noopener"
            >
              <MessageCircle aria-hidden="true" />
              Escribir por mensaje · {redMensaje.nombre}
            </a>
          ) : null}
        </>
      }
    >
      <div className="fugatti-boletos-fase">
        <span className="fugatti-fase-punto" aria-hidden="true" />
        {festival.fase}
      </div>

      {festival.textoBoletos ? (
        <p
          className="fugatti-sobre-parrafo"
          style={{ marginTop: 16, textAlign: "center" }}
        >
          {festival.textoBoletos}
        </p>
      ) : null}

      <div className="fugatti-detalles">
        <div className="fugatti-detalle">
          <small>Fecha</small>
          <strong>{festival.fechas || "Por anunciar"}</strong>
        </div>
        <div className="fugatti-detalle">
          <small>Sede</small>
          <strong>{festival.lugar || "Por anunciar"}</strong>
        </div>
        <div className="fugatti-detalle">
          <small>Dirección</small>
          <strong>{festival.direccion || "Por anunciar"}</strong>
        </div>
      </div>
    </Hoja>
  );
}
