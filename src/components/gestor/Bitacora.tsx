"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Table2,
} from "lucide-react";
import { pedirGestor } from "./api";

type EventoBitacora = {
  fechaISO: string;
  actor: string;
  accion: string;
  detalle?: string;
};

type RespuestaBitacora = {
  eventos: EventoBitacora[];
  total: number;
  paginas: number;
  actores?: string[];
  acciones?: string[];
};

const POR_PAGINA = 25;

type Filtros = {
  actor: string;
  accion: string;
  desde: string;
  hasta: string;
};

const FILTROS_VACIOS: Filtros = { actor: "", accion: "", desde: "", hasta: "" };

export function Bitacora() {
  const [pagina, setPagina] = useState(1);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VACIOS);
  const [datos, setDatos] = useState<RespuestaBitacora | null>(null);
  const [, setCargando] = useState(true);

  const [falloTemporal, setFalloTemporal] = useState(false);
  const [sesionCaida, setSesionCaida] = useState(false);

  const hayFiltros =
    filtros.actor || filtros.accion || filtros.desde || filtros.hasta;

  const cargar = useCallback(
    async (paginaPedida: number, filtrosPedidos: Filtros) => {
      const params = new URLSearchParams({
        pagina: String(paginaPedida),
        porPagina: String(POR_PAGINA),
        facetas: "1",
      });
      if (filtrosPedidos.actor) params.set("actor", filtrosPedidos.actor);
      if (filtrosPedidos.accion) params.set("accion", filtrosPedidos.accion);
      if (filtrosPedidos.desde) params.set("desde", filtrosPedidos.desde);
      if (filtrosPedidos.hasta) params.set("hasta", filtrosPedidos.hasta);

      const res = await pedirGestor(
        `/api/biblioteca/auditoria?${params.toString()}`,
      );
      if (!res) {
        setSesionCaida(true);
        return;
      }

      if (res.status === 429 || res.status >= 500) {
        setCargando(true);
        setFalloTemporal(true);
        window.setTimeout(
          () => void cargar(paginaPedida, filtrosPedidos),
          3000,
        );
        return;
      }
      if (!res.ok) {
        setCargando(false);
        setFalloTemporal(true);
        return;
      }
      setFalloTemporal(false);
      const data = (await res
        .json()
        .catch(() => null)) as RespuestaBitacora | null;
      if (data) setDatos(data);
      setCargando(false);
    },
    [],
  );

  useEffect(() => {
    void cargar(pagina, filtros);
  }, [pagina, filtros, cargar]);

  const cambiarFiltro = (cambio: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, ...cambio }));
    setPagina(1);
  };

  if (sesionCaida) {
    return (
      <>
        <header className="panel-pagina-cabecera">
          <div>
            <h1 className="panel-cabecera-titulo">Bitácora del panel</h1>
            <p className="panel-cabecera-descripcion">
              Tu acceso expiró: vuelve a entrar para consultarla.
            </p>
          </div>
        </header>
        <section className="panel-tarjeta" aria-label="Acceso expirado">
          <div className="panel-config-pin-acciones">
            <Link className="panel-boton panel-boton-primario" href="/acceso">
              Entrar al panel
            </Link>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <header className="panel-pagina-cabecera">
        <div>
          <h1 className="panel-cabecera-titulo">
            <Table2
              aria-hidden="true"
              style={{ width: 18, height: 18, verticalAlign: "-3px" }}
            />{" "}
            Bitácora del panel
          </h1>
          <p className="panel-cabecera-descripcion">
            Quién, qué y cuándo se cambió — del más reciente al más antiguo, sin
            secretos jamás.
          </p>
        </div>
        <Link
          className="panel-boton panel-boton-sm"
          href="/gestor?cfg=bitacora"
        >
          <ArrowLeft aria-hidden="true" />
          Volver al panel
        </Link>
      </header>

      <div className="panel-bitacora-filtros">
        <div className="panel-campo">
          <label htmlFor="filtro-actor">Persona</label>
          <select
            id="filtro-actor"
            value={filtros.actor}
            onChange={(e) => cambiarFiltro({ actor: e.target.value })}
          >
            <option value="">Todas</option>
            {(datos?.actores ?? []).map((actor) => (
              <option key={actor} value={actor}>
                {actor}
              </option>
            ))}
          </select>
        </div>
        <div className="panel-campo">
          <label htmlFor="filtro-accion">Acción</label>
          <select
            id="filtro-accion"
            value={filtros.accion}
            onChange={(e) => cambiarFiltro({ accion: e.target.value })}
          >
            <option value="">Todas</option>
            {(datos?.acciones ?? []).map((accion) => (
              <option key={accion} value={accion}>
                {accion}
              </option>
            ))}
          </select>
        </div>
        <div className="panel-campo">
          <label htmlFor="filtro-desde">Desde</label>
          <input
            id="filtro-desde"
            type="date"
            value={filtros.desde}
            max={filtros.hasta || undefined}
            onChange={(e) => cambiarFiltro({ desde: e.target.value })}
          />
        </div>
        <div className="panel-campo">
          <label htmlFor="filtro-hasta">Hasta</label>
          <input
            id="filtro-hasta"
            type="date"
            value={filtros.hasta}
            min={filtros.desde || undefined}
            onChange={(e) => cambiarFiltro({ hasta: e.target.value })}
          />
        </div>
        {hayFiltros ? (
          <button
            className="panel-boton panel-boton-sm"
            type="button"
            onClick={() => cambiarFiltro(FILTROS_VACIOS)}
          >
            <RotateCcw aria-hidden="true" />
            Limpiar filtros
          </button>
        ) : null}
      </div>

      {datos ? (
        datos.eventos.length ? (
          <>
            <div className="panel-tabla-envoltura">
              <table className="panel-tabla">
                <caption>Bitácora completa del panel</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Quién</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.eventos.map((evento) => (
                    <tr
                      key={`${evento.fechaISO}-${evento.accion}-${evento.detalle ?? ""}`}
                    >
                      <td data-campo="Fecha y hora">
                        <time dateTime={evento.fechaISO}>
                          {new Date(evento.fechaISO).toLocaleString("es-MX")}
                        </time>
                      </td>
                      <td data-campo="Quién">{evento.actor}</td>
                      <td data-campo="Acción" className="panel-tabla-accion">
                        {evento.accion}
                      </td>
                      <td data-campo="Detalle" className="panel-tabla-detalle">
                        {evento.detalle ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="panel-bitacora-pie">
              <button
                className="panel-boton panel-boton-sm"
                type="button"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft aria-hidden="true" />
                Anteriores
              </button>
              <span className="panel-config-nota">
                Página {pagina} de {datos.paginas} · {datos.total} evento
                {datos.total === 1 ? "" : "s"}
                {hayFiltros ? " con estos filtros" : ""}
              </span>
              <button
                className="panel-boton panel-boton-sm"
                type="button"
                disabled={pagina >= datos.paginas}
                onClick={() => setPagina((p) => Math.min(datos.paginas, p + 1))}
              >
                Siguientes
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <p className="panel-vacio panel-vacio-chico">
            Nada con estos filtros: prueba ampliar las fechas o quitarlos.
          </p>
        )
      ) : falloTemporal ? (
        <p className="panel-vacio panel-vacio-chico" role="status">
          La bitácora no se pudo leer todavía (el servidor estaba ocupado): se
          reintenta sola en unos segundos.
        </p>
      ) : (
        <p className="panel-espera-linea">Cargando la bitácora…</p>
      )}
    </>
  );
}
