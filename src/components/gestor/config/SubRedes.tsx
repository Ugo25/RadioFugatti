"use client";

import { Check, ExternalLink, Plus, Share2, Trash2 } from "lucide-react";
import { ICONOS_RED, urlHref, type Red } from "@/lib/redes-compartir";
import { IconoRed, etiquetaRed } from "@/components/fugatti/IconoRed";
import type { FestivalDatos } from "@/lib/festival";
import { filaValida } from "./comun";

export type Aviso = { tipo: "ok" | "error"; texto: string };

export function SubRedes({
  esDueno,
  redes,
  setRedes,
  redesCargadas,
  guardandoRedes,
  avisoRedes,
  setAvisoRedes,
  cambiarRed,
  guardarRedes,
  filasInvalidas,
  redesVisibles,
  datosFestival,
}: {
  esDueno: boolean;
  redes: Red[];
  setRedes: React.Dispatch<React.SetStateAction<Red[]>>;
  redesCargadas: boolean;
  guardandoRedes: boolean;
  avisoRedes: Aviso | null;
  setAvisoRedes: (a: Aviso | null) => void;
  cambiarRed: (i: number, cambios: Partial<Red>) => void;
  guardarRedes: () => Promise<void>;
  filasInvalidas: number;
  redesVisibles: Red[];
  datosFestival: FestivalDatos;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Enlaces del festival">
      <h2 className="panel-tarjeta-titulo">
        <ExternalLink aria-hidden="true" />
        Enlaces del festival
      </h2>
      <p className="panel-tarjeta-sub">
        Los enlaces de la radio en un solo lugar: lo que guardes aquí aparece
        como iconos arriba del reproductor, como filas en Sobre y en la lista de
        abajo. El enlace de boletos se edita en la sección del evento; el enlace
        "Ir al cartel" de la hoja del cartel también sale de aquí — añade un
        enlace con el nombre "Cartel" y su URL. Con la lista vacía la radio no
        muestra ningún enlace.
      </p>

      {esDueno ? (
        <div className="panel-redes">
          {redesCargadas ? (
            <>
              {redes.map((red, i) => {
                const invalida = !filaValida(red);
                return (
                  <div
                    key={i}
                    className={`panel-red-fila${invalida ? " panel-red-fila-invalida" : ""}`}
                  >
                    <div className="panel-red-campos">
                      <input
                        type="text"
                        value={red.nombre}
                        placeholder="Nombre (Instagram, Web…)"
                        aria-label={`Nombre del enlace ${i + 1}`}
                        maxLength={40}
                        onChange={(e) =>
                          cambiarRed(i, { nombre: e.target.value })
                        }
                      />
                      <input
                        type="url"
                        value={red.url}
                        placeholder="https://…"
                        aria-label={`Enlace ${i + 1}`}
                        onChange={(e) => cambiarRed(i, { url: e.target.value })}
                      />
                      <select
                        value={red.icono}
                        aria-label={`Icono del enlace ${i + 1}`}
                        onChange={(e) =>
                          cambiarRed(i, { icono: e.target.value })
                        }
                      >
                        {ICONOS_RED.map((icono) => (
                          <option key={icono} value={icono}>
                            {icono}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      className="panel-icono panel-icono-peligro"
                      type="button"
                      aria-label={`Quitar ${red.nombre || "enlace sin nombre"}`}
                      title="Quitar"
                      onClick={() => {
                        setRedes((lista) => lista.filter((_, j) => j !== i));
                        setAvisoRedes(null);
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
              {filasInvalidas > 0 ? (
                <p className="panel-config-aviso panel-config-aviso-error">
                  {filasInvalidas}{" "}
                  {filasInvalidas === 1
                    ? "fila incompleta"
                    : "filas incompletas"}
                  : falta nombre o el enlace no empieza con https: guardan —
                  corrígelas o quítalas.
                </p>
              ) : null}
              <div className="panel-red-acciones">
                <button
                  className="panel-boton"
                  type="button"
                  disabled={redes.length >= 8}
                  onClick={() =>
                    setRedes((lista) => [
                      ...lista,
                      { nombre: "", url: "", icono: "web" },
                    ])
                  }
                >
                  <Plus aria-hidden="true" />
                  Agregar enlace
                </button>
                <button
                  className="panel-boton panel-boton-primario"
                  type="button"
                  disabled={guardandoRedes || filasInvalidas > 0}
                  onClick={() => void guardarRedes()}
                >
                  <Check aria-hidden="true" />
                  {guardandoRedes ? "Guardando…" : "Guardar enlaces"}
                </button>
              </div>
              {avisoRedes ? (
                <p
                  className={`panel-config-aviso${avisoRedes.tipo === "error" ? " panel-config-aviso-error" : ""}`}
                >
                  {avisoRedes.texto}
                </p>
              ) : null}
            </>
          ) : (
            <p className="panel-espera-linea">Cargando los enlaces…</p>
          )}
        </div>
      ) : (
        <p className="panel-config-nota">
          Los enlaces los edita el dueño de la radio.
        </p>
      )}

      <div className="panel-enlaces-vista">
        <p className="panel-config-subtitulo">
          <Share2 aria-hidden="true" />
          Así se ven en el festival
        </p>
        <ul className="panel-config-enlaces">
          {redesVisibles.map((red) => (
            <li key={`${red.nombre}-${red.url}`}>
              <span>
                <IconoRed icono={red.icono} className="panel-enlace-icono" />
                {red.nombre}
              </span>
              <a href={urlHref(red.url)} target="_blank" rel="noopener">
                {etiquetaRed(red.url)}
                <ExternalLink aria-hidden="true" />
              </a>
            </li>
          ))}
          <li>
            <span>Boletos</span>
            {datosFestival.urlBoletos ? (
              <a
                href={urlHref(datosFestival.urlBoletos)}
                target="_blank"
                rel="noopener"
              >
                {datosFestival.etiquetaBoletos || "Boletos"}
                {datosFestival.fase ? ` · ${datosFestival.fase}` : ""}
                <ExternalLink aria-hidden="true" />
              </a>
            ) : (
              <span className="panel-config-nota">Sin enlace guardado</span>
            )}
          </li>
        </ul>
        <p className="panel-config-nota">
          La lista se actualiza en la radio en cuanto guardas; el enlace de
          boletos viene del cartel del festival.
        </p>
      </div>
    </section>
  );
}
