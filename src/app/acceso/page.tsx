"use client";

import { useEffect, useState } from "react";
import {
  PuertaBiblioteca,
  PuertaEspera,
} from "@/components/fugatti/PuertaBiblioteca";
import { cabeceraLlave } from "@/lib/llave-cliente";

const CLAVE_REBOTES = "fugatti-rebotes-acceso";
const REBOTES_MAX = 2;
const REBOTES_VENTANA_MS = 30_000;

function contarRebote(): number {
  try {
    const crudo = sessionStorage.getItem(CLAVE_REBOTES);
    const marcas = crudo
      ? (JSON.parse(crudo) as number[]).filter(
          (t) => Date.now() - t < REBOTES_VENTANA_MS,
        )
      : [];
    marcas.push(Date.now());
    sessionStorage.setItem(CLAVE_REBOTES, JSON.stringify(marcas));
    return marcas.length;
  } catch {
    return 1;
  }
}

export default function PaginaAcceso() {
  const [estado, setEstado] = useState<"revisando" | "afuera">("revisando");
  const [pinCambiado, setPinCambiado] = useState(false);
  const [sesionCaducada, setSesionCaducada] = useState(false);
  const [cuentaCreada, setCuentaCreada] = useState(false);

  useEffect(() => {
    if (window.location.search.includes("pin-cambiado=1")) {
      setPinCambiado(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("pin-cambiado");
      window.history.replaceState({}, "", url.pathname);
    }

    try {
      if (sessionStorage.getItem("fugatti-sesion-caducada") === "1") {
        setSesionCaducada(true);
        sessionStorage.removeItem("fugatti-sesion-caducada");
      }
    } catch {}

    try {
      if (sessionStorage.getItem("fugatti-cuenta-creada") === "1") {
        setCuentaCreada(true);
        sessionStorage.removeItem("fugatti-cuenta-creada");
      }
    } catch {}
    fetch("/api/biblioteca/sesion", {
      cache: "no-store",
      headers: cabeceraLlave(),
    })
      .then((r) => {
        if (r.status === 429 || r.status >= 500) {
          return null as { conectado?: boolean } | null;
        }
        return r.json().catch(() => null) as Promise<{
          conectado?: boolean;
        } | null>;
      })
      .then((d: { conectado?: boolean } | null) => {
        if (d === null) {
          setEstado("afuera");
          return;
        }
        if (d.conectado && contarRebote() <= REBOTES_MAX) {
          window.location.replace("/gestor");
        } else {
          setEstado("afuera");
        }
      })
      .catch(() => setEstado("afuera"));
  }, []);

  if (estado === "revisando") {
    return <PuertaEspera texto="Abriendo la puerta…" />;
  }

  return (
    <>
      {pinCambiado ? (
        <p className="puerta-aviso-pin" role="status">
          PIN cambiado con éxito: entra ahora con tu PIN nuevo.
        </p>
      ) : null}
      {sesionCaducada ? (
        <p className="puerta-aviso-pin puerta-aviso-neutro" role="status">
          Tu sesión se cerró (caducó o el PIN cambió): identifícate de nuevo.
        </p>
      ) : null}
      {cuentaCreada ? (
        <p className="puerta-aviso-pin" role="status">
          Tu cuenta de dueño quedó creada: entra ahora con tu correo o usuario y tu
          contraseña. En Configuración → Acceso puedes desactivar el PIN de
          rescate para siempre.
        </p>
      ) : null}
      <PuertaBiblioteca
        titulo="Panel de la radio"
        subtitulo="El control de toda la radio: biblioteca, álbumes, letras y cuentas. Entra con tu cuenta para administrar, o con el PIN temporal para ver."
        alEntrar={(exigeCambioPin) => {
          if (exigeCambioPin) {
            try {
              sessionStorage.setItem("fugatti-pantalla-pin", "1");
            } catch {}
            window.location.replace("/gestor?pantalla=pin-inicial");
            return;
          }
          window.location.replace("/gestor");
        }}
      />
    </>
  );
}
