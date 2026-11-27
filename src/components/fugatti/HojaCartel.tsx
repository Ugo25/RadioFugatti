"use client";

import { ArrowUpRight, Image as ImageIcon } from "lucide-react";
import { CARTEL_IMAGEN } from "@/lib/festival";
import type { Red } from "@/lib/redes-compartir";
import { urlHref } from "@/lib/redes-compartir";
import { Hoja } from "./Hoja";
import { useFestival } from "./FestivalProvider";

export function HojaCartel({
  abierto,
  alCerrar,
  redes = [],
}: {
  abierto: boolean;
  alCerrar: () => void;
  redes?: Red[];
}) {
  const { festival } = useFestival();

  const redCartel = redes.find((r) => /cartel|poster/i.test(r.nombre));
  const enlaceCartel = festival.urlCartel || redCartel?.url || null;
  const cartel = festival.cartelUrl || CARTEL_IMAGEN;
  const hayCartel = !!cartel;

  return (
    <Hoja
      id="hojaCartel"
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Cartel"
      subtitulo={`${festival.fase} · ${festival.edicion}`}
      etiqueta="Cartel del festival"
      pie={
        enlaceCartel ? (
          <a
            className="fugatti-accion fugatti-accion-primaria"
            href={urlHref(enlaceCartel)}
            target="_blank"
            rel="noopener"
          >
            Ir al cartel
            <ArrowUpRight aria-hidden="true" />
          </a>
        ) : null
      }
    >
      <div className="fugatti-cartel-imagen">
        {hayCartel ? (
          <img
            src={cartel}
            alt={`Cartel oficial de ${festival.titulo}: ${festival.cartelLista
              .map((a) => a.nombre)
              .join(", ")}`}
            width={880}
            height={1218}
          />
        ) : (
          <div
            className="fugatti-cartel-hueco"
            role="img"
            aria-label="Todavía sin cartel"
          >
            <ImageIcon aria-hidden="true" />
            <span>Sube tu cartel desde el panel: Apariencia → Cartel</span>
          </div>
        )}
      </div>

      <p className="fugatti-nota">
        {festival.fechas} · {festival.lugar}, {festival.ciudad}
      </p>
    </Hoja>
  );
}
