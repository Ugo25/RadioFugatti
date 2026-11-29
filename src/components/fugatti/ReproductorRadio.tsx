"use client";

import { useState } from "react";
import {
  Info,
  Loader2,
  MessageSquareText,
  Music2,
  Pause,
  Play,
  Ticket,
  Users,
} from "lucide-react";
import {
  formatearRestante,
  formatearTiempo,
  TEXTOS,
  type Cancion,
  type Silencio,
} from "@/lib/radio";
import { logoDeRadio, useFestival } from "./FestivalProvider";
import { urlHref } from "@/lib/redes-compartir";

export function ReproductorRadio({
  cancion,
  sonando,
  transcurridoSeg,
  espectadores,
  aviso,
  silencio = null,
  listo = false,
  iniciando = false,
  preview = false,
  alAlternar,
  alLetra,
  alCartel,
  alSobre,
}: {
  cancion: Cancion | null;
  sonando: boolean;
  transcurridoSeg: number;
  espectadores: number | null;
  aviso: string;
  silencio?: Silencio | null;
  listo?: boolean;
  iniciando?: boolean;

  preview?: boolean;
  alAlternar: () => void;
  alLetra: () => void;
  alCartel: () => void;
  alSobre: () => void;
}) {
  const { festival, eventoActivo, seccionBoletos } = useFestival();
  const ocultos = festival.botonesOcultos ?? [];
  const verLetra = !ocultos.includes("letra");
  const verCartel = !ocultos.includes("cartel");
  const verSobre = !ocultos.includes("sobre");

  const titulo = silencio
    ? silencio.motivo === "nocturno"
      ? (silencio.titulo ?? TEXTOS.graciasTitulo)
      : festival.nombre || TEXTOS.sinCancionTitulo
    : (cancion?.titulo ?? (festival.nombre || TEXTOS.sinCancionTitulo));
  const artista = silencio
    ? silencio.motivo === "nocturno"
      ? (silencio.detalle ?? TEXTOS.silencioNocturno)
      : `Radio ${festival.nombre}`
    : (cancion?.artista ?? `Radio ${festival.nombre}`);
  const album = silencio ? undefined : cancion?.album;
  const portada = cancion?.portada ?? logoDeRadio(festival);

  const [portadaCaida, setPortadaCaida] = useState(false);
  const [claveCaida, setClaveCaida] = useState("");

  const portadaCayo = portadaCaida && claveCaida === portada;
  if (portadaCaida && claveCaida !== portada) {
    setPortadaCaida(false);
    setClaveCaida("");
  }
  const portadaVisible = portada && !portadaCayo;
  const porcentaje =
    !silencio && cancion?.duracionSeg && cancion.duracionSeg > 0
      ? Math.min(100, (transcurridoSeg / cancion.duracionSeg) * 100)
      : 0;
  const restante = cancion?.duracionSeg
    ? cancion.duracionSeg - transcurridoSeg
    : 0;

  return (
    <div className="fugatti-wrapper">
      <section className="fugatti-tarjeta" aria-label="Radio">
        <div className={`fugatti-portada ${sonando ? "sonando" : "en-pausa"}`}>
          {portadaVisible ? (
            <img
              src={portada}
              alt={
                cancion
                  ? `Portada de ${cancion.titulo}`
                  : `Logo de ${festival.nombre}`
              }
              width={640}
              height={640}
              onError={() => {
                setPortadaCaida(true);
                setClaveCaida(portada);
              }}
            />
          ) : (
            <span
              className="fugatti-portada-hueco"
              aria-label="Sin logo todavía"
            >
              {festival.nombre.charAt(0) || "R"}
            </span>
          )}
        </div>

        <div className="fugatti-info">
          <div className="fugatti-info-texto">
            <h2 className="fugatti-titulo">{titulo}</h2>
            <p className="fugatti-artista">{artista}</p>
            {album ? <p className="fugatti-album">{album}</p> : null}
          </div>
          <span
            className="fugatti-oyentes"
            title={
              espectadores !== null
                ? "Personas escuchando ahora"
                : "Se conecta con la señal"
            }
            aria-label={
              espectadores === null
                ? "Espectadores: sin conectar"
                : espectadores === 1
                  ? "1 persona escuchando"
                  : `${espectadores} personas escuchando`
            }
          >
            <Users aria-hidden="true" />
            {espectadores !== null ? espectadores : "—"}
          </span>
        </div>

        <div className="fugatti-progreso" aria-hidden={!cancion}>
          <div className="fugatti-progreso-pista">
            <div
              key={cancion?.id ?? "senal"}
              className={`fugatti-progreso-barra${sonando ? " sonando" : ""}`}
              style={{ width: `${porcentaje}%` }}
            />
          </div>
          <div className="fugatti-progreso-tiempos">
            <span>
              {!silencio && cancion ? formatearTiempo(transcurridoSeg) : "–:–"}
            </span>
            <span>
              {!silencio && cancion ? formatearRestante(restante) : "–:–"}
            </span>
          </div>
        </div>

        <div className="fugatti-controles">
          <button
            className="fugatti-cta"
            type="button"
            onClick={alAlternar}
            aria-pressed={sonando}
            aria-label={
              preview
                ? "Vista previa: la señal no suena aquí"
                : iniciando
                  ? "Detener la carga"
                  : sonando
                    ? "Pausar la radio"
                    : "Reproducir la radio"
            }
            title={preview ? "Vista previa: la señal no suena aquí" : undefined}
            disabled={preview}
          >
            {iniciando || (!listo && !sonando) ? (
              <Loader2 aria-hidden="true" className="fugatti-cta-girando" />
            ) : sonando ? (
              <Pause aria-hidden="true" fill="currentColor" />
            ) : (
              <Play aria-hidden="true" fill="currentColor" />
            )}
          </button>
        </div>

        <p className="fugatti-aviso" role="status">
          {aviso}
        </p>

        {(verLetra || verCartel || verSobre) && (
          <div className="fugatti-botones-detalle">
            {verLetra ? (
              <button
                className="fugatti-boton-detalle fugatti-boton-detalle-ancho"
                type="button"
                onClick={alLetra}
                aria-haspopup="dialog"
              >
                <MessageSquareText aria-hidden="true" />
                Ver la letra
              </button>
            ) : null}
            {verCartel ? (
              <button
                className="fugatti-boton-detalle"
                type="button"
                onClick={alCartel}
                aria-haspopup="dialog"
              >
                <Music2 aria-hidden="true" />
                Ver el cartel
              </button>
            ) : null}
            {verSobre ? (
              <button
                className="fugatti-boton-detalle"
                type="button"
                onClick={alSobre}
                aria-haspopup="dialog"
              >
                <Info aria-hidden="true" />
                Sobre la radio
              </button>
            ) : null}
          </div>
        )}

        {seccionBoletos ? (
          <div className="fugatti-enlaces">
            {eventoActivo ? (
              <a
                className="fugatti-enlace"
                href={urlHref(festival.urlBoletos)}
                target="_blank"
                rel="noopener"
              >
                <Ticket aria-hidden="true" />
                {festival.etiquetaBoletos}
              </a>
            ) : (
              <span
                className="fugatti-enlace fugatti-enlace-inactivo"
                title={festival.mensajeSinEvento}
              >
                <Ticket aria-hidden="true" />
                {festival.mensajeSinEvento}
              </span>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
