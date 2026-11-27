"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import type { Red } from "@/lib/redes-compartir";
import { urlHref } from "@/lib/redes-compartir";
import { IconoRed } from "./IconoRed";
import { useFestival } from "./FestivalProvider";

export function Encabezado({
  alCompartir,
  redes = [],
}: {
  alCompartir: () => void;
  redes?: Red[];
}) {
  const { festival } = useFestival();

  const [logoHeaderCaido, setLogoHeaderCaido] = useState(false);

  const lista: Red[] = redes;

  return (
    <header className="fugatti-header">
      {festival.logoHeaderUrl && !logoHeaderCaido ? (
        <h1 className="fugatti-header-logo">
          <img
            src={festival.logoHeaderUrl}
            alt={festival.nombre}
            className="fugatti-header-logo-img"
            onError={() => setLogoHeaderCaido(true)}
          />
        </h1>
      ) : (
        <h1>
          <span className="fugatti-inicial">{festival.nombre.charAt(0)}</span>
          {festival.nombre.slice(1)}
        </h1>
      )}
      <div className="fugatti-header-linea">
        <span>{festival.subtitulo}</span>
        <span
          className="fugatti-fase fugatti-fase-vivo"
          role="status"
          aria-label="Señal en vivo"
        >
          <span className="fugatti-fase-punto" aria-hidden="true" />
          En vivo
        </span>
      </div>
      <div className="fugatti-creditos">
        <span>{festival.edicion}</span>
        {lista.map((red) =>
          urlHref(red.url) ? (
            <a
              key={`${red.nombre}-${red.url}`}
              className="fugatti-red"
              href={urlHref(red.url)}
              target="_blank"
              rel="noopener"
              aria-label={red.nombre}
              title={red.nombre}
            >
              <IconoRed icono={red.icono} />
            </a>
          ) : null,
        )}
        <button
          className="fugatti-red"
          type="button"
          onClick={alCompartir}
          title="Compartir el festival"
          aria-label="Compartir el festival"
        >
          <Share2 aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
