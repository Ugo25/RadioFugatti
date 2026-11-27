"use client";

import {
  Activity,
  Album as AlbumIcon,
  Disc3,
  FileText,
  HardDrive,
  Mic2,
  Music2,
  Users,
} from "lucide-react";
import {
  faltaCuanto,
  formatoDuracion,
  formatoDuracionLarga,
  formatoTamano,
  iniciales,
  type AlAire,
  type AlbumPanel,
  type ArtistaPanel,
  type Cancion,
  type CuentaPanel,
  type EstadoSenal,
  type HistorialOyentes,
  type MetaBiblioteca,
  type Seccion,
} from "./tipos";

import { ControlAlAire, SparklineOyentes } from "./ResumenControlAire";


export function Resumen({
  canciones,
  albumes,
  artistas,
  meta,
  cuentas,
  alAire,
  oyentes,
  historial,
  senal,
  esDueno,
  soloLectura = false,
  onIrA,
  onRefrescarAire,
  onDesconexion,
}: {
  canciones: Cancion[];
  albumes: AlbumPanel[];
  artistas: ArtistaPanel[];
  meta: MetaBiblioteca | null;
  cuentas: CuentaPanel[];
  alAire: AlAire | null;
  oyentes: number | null;
  historial: HistorialOyentes | null;
  senal: EstadoSenal | null;
  esDueno: boolean;

  soloLectura?: boolean;
  onIrA: (seccion: Seccion, albumId?: string | null) => void;
  onRefrescarAire: () => void;
  onDesconexion: () => void;
}) {
  const conLetra = canciones.filter((c) => c.conLetra).length;
  const instrumentales = canciones.filter((c) => c.instrumental).length;
  const sueltas = canciones.filter((c) => !c.albumId).length;
  const activas = meta?.activas ?? canciones.filter((c) => c.activa).length;
  const ultimas = [...canciones]
    .sort((a, b) => b.subidoISO.localeCompare(a.subidoISO))
    .slice(0, 5);

  const conteo = [
    ...albumes.map((a) => ({ nombre: a.nombre, n: a.canciones, id: a.id })),
    { nombre: "Sin álbum", n: sueltas, id: null as string | null },
  ].sort((a, b) => b.n - a.n);
  const maximo = Math.max(1, ...conteo.map((c) => c.n));

  const silenciada = !!senal?.silenciada;

  return (
    <div className="panel-resumen">
      <section className="panel-senal" aria-label="Estado de la señal">
        <div className="panel-senal-info">
          <p className="panel-senal-titulo">
            <Activity aria-hidden="true" />
            La señal
          </p>
          {alAire ? (
            <>
              <div className="panel-senal-cancion">
                {alAire.portada ? (
                  <img src={alAire.portada} alt="" width={64} height={64} />
                ) : (
                  <span className="panel-senal-sin-portada" aria-hidden="true">
                    <Disc3 />
                  </span>
                )}
                <div>
                  <h3>{alAire.titulo}</h3>
                  <p>
                    {alAire.artista}
                    {alAire.album ? ` · ${alAire.album}` : ""}
                  </p>
                </div>
              </div>
              <span className="panel-pill panel-pill-verde">
                <span
                  className="panel-punto panel-punto-verde panel-punto-latido"
                  aria-hidden="true"
                />
                Al aire
              </span>
            </>
          ) : silenciada ? (
            <>
              <p className="panel-senal-apagada">
                {senal?.motivo === "nocturno"
                  ? `Silencio nocturno programado (${senal.nocturno.desde}–${senal.nocturno.hasta}, hora local de la radio).`
                  : "Silencio de emergencia activo: la señal está cortada para todos los oyentes."}{" "}
                {senal?.reanudacionISO
                  ? `Vuelve ${faltaCuanto(senal.reanudacionISO)}.`
                  : "Reactívala desde el control de la señal."}
              </p>
              <span className="panel-pill panel-pill-roja">
                <span
                  className="panel-punto panel-punto-rojo"
                  aria-hidden="true"
                />
                Silenciada
              </span>
            </>
          ) : (
            <>
              <p className="panel-senal-apagada">
                La señal está apagada: no hay canciones activas en la rotación.
              </p>
              <button
                className="panel-boton"
                type="button"
                onClick={() => onIrA("biblioteca")}
              >
                Activar canciones
              </button>
            </>
          )}
        </div>
        <div className="panel-senal-audiencia">
          <p className="panel-senal-dato-numero">
            {oyentes ?? "—"}
            <span className="panel-senal-dato-texto">
              oyente{oyentes === 1 ? "" : "s"} ahora
            </span>
          </p>
          <SparklineOyentes historial={historial} />
          {historial ? (
            <p className="panel-senal-audiencia-datos">
              <span>hace 24 h</span>
              <span>
                pico {historial.pico} · promedio {historial.promedio}
              </span>
              <span>ahora</span>
            </p>
          ) : null}
        </div>
      </section>

      <ControlAlAire
        alAire={alAire}
        senal={senal}
        soloLectura={soloLectura}
        onRefrescarAire={onRefrescarAire}
        onDesconexion={onDesconexion}
      />

      <div className="panel-metricas">
        <article className="panel-metrica">
          <p className="panel-metrica-marca">
            <Music2 aria-hidden="true" />
            Canciones
          </p>
          <p className="panel-metrica-numero">{canciones.length}</p>
          <p className="panel-metrica-detalle">
            {activas} en rotación · {canciones.length - activas} en pausa
          </p>
        </article>

        <article className="panel-metrica">
          <p className="panel-metrica-marca">
            <AlbumIcon aria-hidden="true" />
            Álbumes
          </p>
          <p className="panel-metrica-numero">{albumes.length}</p>
          <p className="panel-metrica-detalle">{sueltas} canciones sueltas</p>
        </article>

        <article className="panel-metrica">
          <p className="panel-metrica-marca">
            <Mic2 aria-hidden="true" />
            Artistas
          </p>
          <p className="panel-metrica-numero">{artistas.length}</p>
          <p className="panel-metrica-detalle">
            {artistas
              .slice(0, 2)
              .map((a) => a.nombre)
              .join(" · ")}
            {artistas.length > 2 ? ` y ${artistas.length - 2} más` : ""}
          </p>
        </article>

        <article className="panel-metrica">
          <p className="panel-metrica-marca">
            <FileText aria-hidden="true" />
            Letras
          </p>
          <p className="panel-metrica-numero">
            {conLetra}
            <span className="panel-metrica-division">/</span>
            {canciones.length}
          </p>
          <p className="panel-metrica-detalle">
            {canciones.length - conLetra} sin letra
            {instrumentales
              ? ` · ${instrumentales} instrumental${instrumentales === 1 ? "" : "es"}`
              : ""}
          </p>
        </article>

        <article className="panel-metrica">
          <p className="panel-metrica-marca">
            <HardDrive aria-hidden="true" />
            Almacén
          </p>
          <p className="panel-metrica-numero">
            {formatoTamano(meta?.tamanoBytes ?? 0)}
          </p>
          <p className="panel-metrica-detalle">
            {formatoDuracionLarga(
              canciones.reduce((s, c) => s + c.duracionSeg, 0),
            )}{" "}
            de música
          </p>
        </article>

        {esDueno ? (
          <article className="panel-metrica">
            <p className="panel-metrica-marca">
              <Users aria-hidden="true" />
              Cuentas
            </p>
            <p className="panel-metrica-numero">{cuentas.length}</p>
            <p className="panel-metrica-detalle">
              {cuentas.filter((c) => c.activo).length} activas ·{" "}
              {cuentas.filter((c) => c.rol === "dueno").length} dueño
            </p>
          </article>
        ) : null}
      </div>

      <div className="panel-resumen-columnas">
        <section className="panel-tarjeta" aria-label="Canciones por álbum">
          <h2 className="panel-tarjeta-titulo">Canciones por álbum</h2>
          {conteo.length ? (
            <ul className="panel-grafica">
              {conteo.map((grupo) => (
                <li key={grupo.nombre}>
                  <button
                    type="button"
                    className="panel-grafica-fila"
                    onClick={() => onIrA("biblioteca", grupo.id)}
                    title={`Ver las ${grupo.n} canciones de ${grupo.nombre}`}
                  >
                    <span className="panel-grafica-nombre">{grupo.nombre}</span>
                    <span className="panel-grafica-pista">
                      <span
                        className="panel-grafica-barra"
                        style={{
                          width: `${Math.max(6, (grupo.n / maximo) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className="panel-grafica-numero">{grupo.n}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel-vacio-chico">
              Aún no hay álbumes ni canciones que contar.
            </p>
          )}
        </section>

        <section className="panel-tarjeta" aria-label="Últimas subidas">
          <h2 className="panel-tarjeta-titulo">Últimas subidas</h2>
          {ultimas.length ? (
            <ul className="panel-ultimas">
              {ultimas.map((cancion) => {
                const album = albumes.find((a) => a.id === cancion.albumId);
                return (
                  <li key={cancion.id} className="panel-ultima">
                    <span className="panel-ultima-portada" aria-hidden="true">
                      {cancion.portada ? (
                        <img
                          src={cancion.portada}
                          alt=""
                          width={40}
                          height={40}
                        />
                      ) : (
                        <span className="panel-ultima-iniciales">
                          {iniciales(cancion.titulo)}
                        </span>
                      )}
                    </span>
                    <span className="panel-ultima-datos">
                      <span className="panel-ultima-titulo">
                        {cancion.titulo}
                      </span>
                      <span className="panel-ultima-meta">
                        {cancion.artista}
                        {album ? ` · ${album.nombre}` : ""}
                      </span>
                    </span>
                    <span className="panel-ultima-derecha">
                      <span className="panel-ultima-duracion">
                        {formatoDuracion(cancion.duracionSeg)}
                      </span>
                      <span
                        className={`panel-pill ${cancion.activa ? "panel-pill-verde" : "panel-pill-gris"}`}
                      >
                        {cancion.activa ? "Al aire" : "En pausa"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="panel-vacio-chico">
              Todavía no hay canciones: sube la primera en la Biblioteca.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
