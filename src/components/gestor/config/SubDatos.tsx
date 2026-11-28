"use client";

import {
  Archive,
  Check,
  Download,
  Music2,
  RefreshCw,
  Timer,
  Trash2,
  Upload,
} from "lucide-react";
import type { MetaBiblioteca } from "../tipos";
import { formatoDuracionLarga, formatoTamano } from "../tipos";
import type { InformeRespaldo } from "@/lib/respaldo";
import type { InformeImportacionCanciones } from "@/lib/respaldo-canciones";
import {
  copiasNombreBonito,
  type AjustesCopiasPanel,
  type EstadoCopiasPanel,
  type InfoCanciones,
} from "./comun";

type Aviso = { tipo: "ok" | "error"; texto: string };

export function SubDatos({
  esDueno,
  totalCanciones,
  duracionTotalSeg,
  meta,
  descargarRespaldo,
  exportar,
  estadoCopias,
  guardandoCopias,
  avisoCopias,
  guardarAjustesCopias,
  hacerCopiaAhora,
  borrarCopiaPanel,
  importando,
  informeImportacion,
  avisoRespaldo,
  entradaArchivo,
  importarRespaldo,
  infoCanciones,
  cargandoInfo,
  cargarInfoCanciones,
  subiendoCanciones,
  progresoCanciones,
  informeCanciones,
  avisoCanciones,
  entradaCanciones,
  importarCanciones,
}: {
  esDueno: boolean;
  totalCanciones: number;
  duracionTotalSeg: number;
  meta: MetaBiblioteca | null;
  descargarRespaldo: () => Promise<void>;
  exportar: () => Promise<void>;
  estadoCopias: EstadoCopiasPanel | null;
  guardandoCopias: boolean;
  avisoCopias: Aviso | null;
  guardarAjustesCopias: (cambios: Partial<AjustesCopiasPanel>) => Promise<void>;
  hacerCopiaAhora: () => Promise<void>;
  borrarCopiaPanel: (nombre: string) => Promise<void>;
  importando: boolean;
  informeImportacion: InformeRespaldo | null;
  avisoRespaldo: Aviso | null;
  entradaArchivo: React.RefObject<HTMLInputElement | null>;
  importarRespaldo: (archivo: File) => void;
  infoCanciones: InfoCanciones | null;
  cargandoInfo: boolean;
  cargarInfoCanciones: () => Promise<void>;
  subiendoCanciones: boolean;
  progresoCanciones: number;
  informeCanciones: InformeImportacionCanciones | null;
  avisoCanciones: Aviso | null;
  entradaCanciones: React.RefObject<HTMLInputElement | null>;
  importarCanciones: (archivo: File) => void;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Datos">
      <h2 className="panel-tarjeta-titulo">
        <Download aria-hidden="true" />
        Datos
      </h2>
      <div className="panel-config-datos">
        <p>
          {totalCanciones} {totalCanciones === 1 ? "canción" : "canciones"} ·{" "}
          {formatoDuracionLarga(duracionTotalSeg)} de música ·{" "}
          {formatoTamano(meta?.tamanoBytes ?? 0)} en disco
        </p>
        {esDueno ? (
          <div className="panel-config-acciones">
            <button
              className="panel-boton panel-boton-primario"
              type="button"
              onClick={() => void descargarRespaldo()}
            >
              <Archive aria-hidden="true" />
              Guardar copia de datos
            </button>
          </div>
        ) : null}
        <details className="panel-config-tecnico">
          <summary>Información técnica</summary>
          <p className="panel-config-nota">
            La biblioteca como archivo de datos (JSON): una herramienta para
            soporte técnico, con los mismos datos que muestra este panel.
          </p>
          <div className="panel-config-acciones">
            <button
              className="panel-boton"
              type="button"
              onClick={() => void exportar()}
            >
              <Download aria-hidden="true" />
              Descargar la biblioteca (archivo de datos)
            </button>
          </div>
        </details>
        <p className="panel-config-nota">
          La copia de datos trae todo lo que no es audio: letras (también las
          pegadas a mano), álbumes, cuentas, silencio nocturno, audiencia e
          imágenes. Ligera y rápida. Las canciones van aparte, en el bloque de
          abajo.
        </p>

        {esDueno ? (
          <div className="panel-config-copias-auto">
            <p className="panel-config-subtitulo">
              <Timer aria-hidden="true" />
              Copias automáticas
            </p>
            <p className="panel-config-nota">
              La radio sola hace copia de datos (la misma de arriba) y la guarda
              en el servidor. Elige cada cuánto y a qué hora — o apágala del
              todo con "Nunca": no se programa ninguna copia y nada más se toca.
            </p>

            {estadoCopias ? (
              <>
                <div className="panel-edicion">
                  <div className="panel-campo">
                    <label htmlFor="copias-auto-frecuencia">
                      Cada cuánto hacer copias
                    </label>
                    <select
                      id="copias-auto-frecuencia"
                      value={estadoCopias.ajustes.frecuencia}
                      disabled={guardandoCopias}
                      onChange={(e) =>
                        void guardarAjustesCopias({
                          frecuencia: e.target
                            .value as AjustesCopiasPanel["frecuencia"],
                        })
                      }
                    >
                      <option value="6h">Cada 6 horas</option>
                      <option value="12h">Cada 12 horas</option>
                      <option value="diaria">Cada día</option>
                      <option value="semanal">Cada semana</option>
                      <option value="nunca">Nunca (desactivadas)</option>
                    </select>
                  </div>
                  <div className="panel-campo">
                    <label htmlFor="copias-auto-hora">
                      Hora local de la copia
                    </label>
                    <input
                      id="copias-auto-hora"
                      type="time"
                      value={estadoCopias.ajustes.hora}
                      disabled={
                        guardandoCopias ||
                        estadoCopias.ajustes.frecuencia === "nunca"
                      }
                      onChange={(e) =>
                        void guardarAjustesCopias({ hora: e.target.value })
                      }
                    />
                  </div>
                  <div className="panel-campo">
                    <label htmlFor="copias-auto-conservar">
                      Copias que se conservan
                    </label>
                    <input
                      id="copias-auto-conservar"
                      type="number"
                      min={1}
                      max={60}
                      value={estadoCopias.ajustes.conservar}
                      disabled={guardandoCopias}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isInteger(n) && n >= 1 && n <= 60) {
                          void guardarAjustesCopias({ conservar: n });
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="panel-config-acciones">
                  <button
                    className="panel-boton"
                    type="button"
                    disabled={guardandoCopias}
                    onClick={() => void hacerCopiaAhora()}
                  >
                    <Archive aria-hidden="true" />
                    {guardandoCopias
                      ? "Haciendo la copia…"
                      : "Hacer una copia ahora"}
                  </button>
                </div>

                <p className="panel-config-nota">
                  {estadoCopias.ajustes.frecuencia === "nunca"
                    ? "Desactivadas: la radio no hará copias por su cuenta (puedes seguir haciéndolas a mano)."
                    : estadoCopias.ultimaCorrectaISO
                      ? `Última copia correcta: ${new Date(estadoCopias.ultimaCorrectaISO).toLocaleString("es-MX")}.`
                      : "Todavía no se ha hecho ninguna copia automática."}
                  {estadoCopias.ultimoFallo
                    ? ` Último fallo: ${estadoCopias.ultimoFallo.motivo}.`
                    : ""}
                </p>

                {estadoCopias.copias.length ? (
                  <details className="panel-config-tecnico">
                    <summary>
                      Copias guardadas en el servidor (
                      {estadoCopias.copias.length})
                    </summary>
                    <ul className="panel-config-copias-lista">
                      {estadoCopias.copias.map((copia) => (
                        <li key={copia.nombre}>
                          <span>{copiasNombreBonito(copia.nombre)}</span>
                          <span className="panel-config-nota">
                            {formatoTamano(copia.bytes)}
                          </span>
                          <button
                            className="panel-boton"
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `¿Borrar la copia ${copiasNombreBonito(copia.nombre)}?`,
                                )
                              ) {
                                void borrarCopiaPanel(copia.nombre);
                              }
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                            Borrar
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <p className="panel-config-nota">
                    No hay copias automáticas guardadas todavía en el servidor.
                  </p>
                )}
              </>
            ) : (
              <p className="panel-config-nota">
                Cargando el estado de las copias automáticas…
              </p>
            )}

            {avisoCopias ? (
              <p
                className={`panel-config-aviso${avisoCopias.tipo === "error" ? " panel-config-aviso-error" : ""}`}
              >
                {avisoCopias.texto}
              </p>
            ) : null}
          </div>
        ) : null}

        {esDueno ? (
          <div className="panel-config-importar">
            <p className="panel-config-subtitulo">
              <Upload aria-hidden="true" />
              Restaurar una copia de datos
            </p>
            <p className="panel-config-nota">
              Acepta la copia que descargaste aquí (o el archivo técnico de la
              biblioteca). Si re-subiste las canciones desde cero, letras,
              álbumes y datos se re-emparejan solos. Los accesos no se tocan.
            </p>
            <input
              ref={entradaArchivo}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              hidden
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = "";
                if (archivo) void importarRespaldo(archivo);
              }}
            />
            <button
              className="panel-boton"
              type="button"
              disabled={importando}
              onClick={() => entradaArchivo.current?.click()}
            >
              <Upload aria-hidden="true" />
              {importando ? "Restaurando…" : "Elegir archivo…"}
            </button>

            {avisoRespaldo ? (
              <p
                className={`panel-config-aviso${avisoRespaldo.tipo === "error" ? " panel-config-aviso-error" : ""}`}
              >
                {avisoRespaldo.texto}
              </p>
            ) : null}

            {informeImportacion ? (
              <div className="panel-config-importar-informe">
                <p>{informeImportacion.aviso}</p>
                <ul>
                  {informeImportacion.cancionesRestauradas ? (
                    <li>
                      {informeImportacion.cancionesRestauradas} canciones de
                      vuelta a la biblioteca
                    </li>
                  ) : null}
                  {informeImportacion.metadatosAplicados ? (
                    <li>
                      {informeImportacion.metadatosAplicados} canciones con
                      datos recuperados
                    </li>
                  ) : null}
                  {informeImportacion.letrasVinculadas ? (
                    <li>
                      {informeImportacion.letrasVinculadas} letras vinculadas
                    </li>
                  ) : null}
                  {informeImportacion.letrasYaEstaban ? (
                    <li>
                      {informeImportacion.letrasYaEstaban} letras que ya estaban
                      al día
                    </li>
                  ) : null}
                  {informeImportacion.albumesRestaurados ? (
                    <li>{informeImportacion.albumesRestaurados} álbumes</li>
                  ) : null}
                  {informeImportacion.festivalRestaurado ? (
                    <li>Datos del festival restaurados</li>
                  ) : null}
                  {informeImportacion.cuentasRecuperadas ? (
                    <li>
                      {informeImportacion.cuentasRecuperadas} cuentas
                      recuperadas
                    </li>
                  ) : null}
                  {informeImportacion.imagenesEscritas ? (
                    <li>{informeImportacion.imagenesEscritas} imágenes</li>
                  ) : null}
                  {informeImportacion.silencioNocturnoRestaurado ? (
                    <li>Silencio nocturno restaurado</li>
                  ) : null}
                  {informeImportacion.historialFusionado ? (
                    <li>Historial de oyentes fusionado</li>
                  ) : null}
                  {informeImportacion.cancionesSinAudio ? (
                    <li>
                      {informeImportacion.cancionesSinAudio} canciones del
                      respaldo sin audio en disco (omitidas)
                    </li>
                  ) : null}
                </ul>
                <button
                  className="panel-boton"
                  type="button"
                  onClick={() => window.location.reload()}
                >
                  <RefreshCw aria-hidden="true" />
                  Recargar el panel
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="panel-config-nota">
            Las copias las maneja el dueño de la radio.
          </p>
        )}
      </div>

      {esDueno ? (
        <div className="panel-config-datos">
          <p className="panel-config-subtitulo">
            <Music2 aria-hidden="true" />
            Copia de canciones (el audio)
          </p>
          <p className="panel-config-nota">
            Solo las canciones, en partes de hasta{" "}
            {infoCanciones?.tamanoParteMB ?? 500} MB que se descargan una por
            una. Cada parte es independiente. Las letras, los álbumes y las
            cuentas NO van aquí: viajan en la copia de datos de arriba.
          </p>

          {infoCanciones ? (
            infoCanciones.canciones ? (
              <>
                <p>
                  {infoCanciones.canciones}{" "}
                  {infoCanciones.canciones === 1 ? "canción" : "canciones"} ·{" "}
                  {formatoTamano(infoCanciones.tamanoBytes)} ·{" "}
                  {infoCanciones.partes}{" "}
                  {infoCanciones.partes === 1 ? "parte" : "partes"}
                </p>
                <p className="panel-config-nota">
                  Al tocar un botón, TU NAVEGADOR baja la parte y te muestra su
                  progreso (el indicador de descargas del navegador): la página
                  no se queda trabada mientras salen los cientos de MB.
                </p>
                <div className="panel-config-acciones">
                  {Array.from({ length: infoCanciones.partes }, (_, i) => (
                    <a
                      key={i}
                      className="panel-boton"
                      href={`/api/biblioteca/respaldo-canciones?parte=${i + 1}`}
                      download
                    >
                      <Download aria-hidden="true" />
                      Descargar parte {i + 1} de {infoCanciones.partes}
                    </a>
                  ))}
                </div>
              </>
            ) : (
              <p className="panel-config-nota">
                La biblioteca está vacía: todavía no hay canciones que copiar.
              </p>
            )
          ) : (
            <button
              className="panel-boton"
              type="button"
              disabled={cargandoInfo}
              onClick={() => void cargarInfoCanciones()}
            >
              <Music2 aria-hidden="true" />
              {cargandoInfo
                ? "Midiendo la biblioteca…"
                : "¿Qué se descargaría?"}
            </button>
          )}

          <div className="panel-config-importar">
            <p className="panel-config-subtitulo">
              <Upload aria-hidden="true" />
              Restaurar canciones
            </p>
            <p className="panel-config-nota">
              Una parte o varias, en el orden que sea: las canciones repetidas
              se saltan solas, así que puedes restaurar dos veces sin duplicar
              nada. Al restaurar todo: primero las canciones, después la copia
              de datos — así letras, álbumes y datos se re-emparejan solos.
            </p>
            {infoCanciones?.detrasDeProxy ? (
              <p className="panel-config-nota">
                Subidas de hasta {infoCanciones.subidaMaxMB ?? 95} MB por
                archivo: el túnel de Cloudflare corta las subidas grandes y por
                eso las partes de la copia salen de ese tamaño. Si tu zip de
                canciones viene de fuera de la radio y pesa más, hay que
                partirlo antes de restaurarlo.
              </p>
            ) : null}
            <input
              ref={entradaCanciones}
              type="file"
              accept=".zip,application/zip"
              hidden
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = "";
                if (archivo) importarCanciones(archivo);
              }}
            />
            <button
              className="panel-boton"
              type="button"
              disabled={subiendoCanciones}
              onClick={() => entradaCanciones.current?.click()}
            >
              <Upload aria-hidden="true" />
              {subiendoCanciones
                ? `Subiendo… ${progresoCanciones}%`
                : "Elegir archivo…"}
            </button>

            {subiendoCanciones ? (
              <progress
                className="panel-progreso"
                value={progresoCanciones}
                max={100}
              />
            ) : null}

            {avisoCanciones ? (
              <p
                className={`panel-config-aviso${avisoCanciones.tipo === "error" ? " panel-config-aviso-error" : ""}`}
              >
                {avisoCanciones.texto}
              </p>
            ) : null}

            {informeCanciones ? (
              <div className="panel-config-importar-informe">
                <p>{informeCanciones.aviso}</p>
                {informeCanciones.yaExistentes > 0 &&
                informeCanciones.importadas === 0 ? (
                  <p className="panel-config-nota">
                    <Check aria-hidden="true" />
                    Todo lo que traía la copia ya estaba en la biblioteca: no
                    hay nada nuevo que cargar (por eso 0 canciones nuevas). Las
                    repetidas se saltan solas para no duplicar nada — no hace
                    falta ningún paso más.
                  </p>
                ) : informeCanciones.yaExistentes > 0 ? (
                  <p className="panel-config-nota">
                    <Check aria-hidden="true" />
                    {informeCanciones.yaExistentes} se saltaron porque ya
                    estaban: la biblioteca queda sin duplicados.
                  </p>
                ) : null}
                {informeCanciones.rechazadas.length ? (
                  <ul>
                    {informeCanciones.rechazadas.slice(0, 20).map((r) => (
                      <li key={r.archivo}>
                        Rechazada «{r.archivo}»: {r.motivo}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {informeCanciones.fallidas.length ? (
                  <ul>
                    {informeCanciones.fallidas.slice(0, 20).map((f) => (
                      <li key={f.archivo}>
                        Falló «{f.archivo}»: {f.motivo}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <button
                  className="panel-boton"
                  type="button"
                  onClick={() => window.location.reload()}
                >
                  <RefreshCw aria-hidden="true" />
                  Recargar el panel
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
