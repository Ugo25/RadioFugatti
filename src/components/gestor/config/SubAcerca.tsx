"use client";

import { Info, Radio } from "lucide-react";
import type { FestivalDatos } from "@/lib/festival";
import type { ConfigResp } from "./comun";

export function SubAcerca({
  datosFestival,
  config,
}: {
  datosFestival: FestivalDatos;
  config: ConfigResp | null;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Acerca de">
      <h2 className="panel-tarjeta-titulo">
        <Info aria-hidden="true" />
        Acerca de
      </h2>
      <div className="panel-config-acerca">
        <p>
          <strong>Panel de {datosFestival.nombre || "la radio"}</strong>
          <span className="panel-pill panel-pill-acento">
            v{config?.version ?? "…"}
          </span>
        </p>
        <p className="panel-config-nota">
          {[
            datosFestival.titulo,
            datosFestival.fechas,
            datosFestival.lugar,
            datosFestival.ciudad,
          ]
            .filter(Boolean)
            .join(" · ") || "Sin textos del evento guardados"}
        </p>
        <a className="panel-boton" href="/" target="_blank" rel="noopener">
          <Radio aria-hidden="true" />
          Ver la radio pública
        </a>
      </div>
      <p className="panel-config-nota">
        Lo que ves arriba lo edita quien tenga el permiso de sitio en la sección
        «Sitio y evento»; esta pantalla «Acerca de» la mantiene quien instala la
        radio.
      </p>
      {config?.acercaBloqueado ? (
        <p className="panel-config-nota">
          El texto «Acerca de la radio» está fijado por quien instaló esta
          radio: no se puede cambiar desde aquí.
        </p>
      ) : null}
    </section>
  );
}
