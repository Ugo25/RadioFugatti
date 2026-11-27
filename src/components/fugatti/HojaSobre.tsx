"use client";

import type { Red } from "@/lib/redes-compartir";
import { urlHref } from "@/lib/redes-compartir";
import { etiquetaRed, IconoRed } from "./IconoRed";
import { Hoja } from "./Hoja";
import { useFestival } from "./FestivalProvider";

export function HojaSobre({
  abierto,
  alCerrar,
  alBoletos,
  redes = [],
}: {
  abierto: boolean;
  alCerrar: () => void;
  alBoletos: () => void;
  redes?: Red[];
}) {
  const { festival, eventoActivo, creditos } = useFestival();

  const lista: Red[] = redes;

  const parrafos = festival.sobreParrafos.filter((p) => p.trim());

  return (
    <Hoja
      id="hojaSobre"
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={`Sobre ${festival.nombre}`}
      subtitulo="Música y arte"
      etiqueta="Sobre el festival"
      pie={
        eventoActivo ? (
          <button
            className="fugatti-accion fugatti-accion-primaria"
            type="button"
            onClick={alBoletos}
          >
            Ver boletos
          </button>
        ) : (
          <p className="fugatti-sobre-sin-evento">
            {festival.mensajeSinEvento}
          </p>
        )
      }
    >
      {parrafos.map((p, i) => (
        <p key={i} className="fugatti-sobre-parrafo">
          {p}
        </p>
      ))}

      <div className="fugatti-sobre-fecha">
        <span className="fugatti-sobre-dia">{festival.fechas}</span>
        <span className="fugatti-sobre-sede">{festival.lugar}</span>
        <span className="fugatti-sobre-ciudad">{festival.ciudad}</span>
      </div>

      <dl className="fugatti-sobre-lista">
        {festival.direccion ? (
          <div className="fugatti-sobre-fila">
            <dt>Dirección</dt>
            <dd>{festival.direccion}</dd>
          </div>
        ) : null}
        {eventoActivo && festival.sobreBoletos ? (
          <div className="fugatti-sobre-fila">
            <dt>Boletos</dt>
            <dd>{festival.sobreBoletos}</dd>
          </div>
        ) : null}
        {lista.map((red) => (
          <div key={`${red.nombre}-${red.url}`} className="fugatti-sobre-fila">
            <dt>{red.nombre}</dt>
            <dd>
              <a href={urlHref(red.url)} target="_blank" rel="noopener">
                <IconoRed icono={red.icono} className="fugatti-sobre-icono" />
                {etiquetaRed(red.url)}
              </a>
            </dd>
          </div>
        ))}
      </dl>

      {creditos ? <p className="fugatti-sobre-creditos">{creditos}</p> : null}
    </Hoja>
  );
}
