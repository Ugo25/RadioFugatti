"use client";

import { ExternalLink, Table2 } from "lucide-react";
import type { EventoPanel } from "./comun";

export function SubBitacora({
  auditoria,
}: {
  auditoria: { eventos: EventoPanel[]; total: number } | null;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Bitácora del panel">
      <h2 className="panel-tarjeta-titulo">
        <Table2 aria-hidden="true" />
        Bitácora del panel
      </h2>
      <p className="panel-config-nota">
        Quién, qué y cuándo se cambió en el panel. Aquí nunca aparecen secretos:
        ni PINes, ni contraseñas, ni las llaves de Spotify. Abajo están los 20
        más recientes; la bitácora completa vive en su propia página.
      </p>

      {auditoria ? (
        auditoria.eventos.length ? (
          <>
            <div className="panel-tabla-envoltura">
              <table className="panel-tabla">
                <caption>Últimos cambios registrados en el panel</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Quién</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {auditoria.eventos.map((evento) => (
                    <tr key={`${evento.fechaISO}-${evento.accion}`}>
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
            <div className="panel-config-pin-acciones">
              <a
                className="panel-boton"
                href="/gestor/bitacora"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink aria-hidden="true" />
                Ver todos los registros
              </a>
              <span className="panel-config-nota">
                {auditoria.total} evento{auditoria.total === 1 ? "" : "s"} en la
                bitácora
              </span>
            </div>
          </>
        ) : (
          <p className="panel-config-nota">
            Todavía no hay nada en la bitácora: cuando alguien cambie algo,
            aparecerá aquí.
          </p>
        )
      ) : (
        <p className="panel-espera-linea">Cargando la bitácora…</p>
      )}
    </section>
  );
}
