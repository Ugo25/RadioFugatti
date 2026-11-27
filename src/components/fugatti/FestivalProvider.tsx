"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import {
  FESTIVAL_DEFECTO,
  LOGO_POR_DEFECTO,
  type FestivalDatos,
} from "@/lib/festival";

type EstadoFestival = {
  festival: FestivalDatos;
  eventoActivo: boolean;
  seccionBoletos: boolean;

  creditos: string;
};

const VALOR_INICIAL: EstadoFestival = {
  festival: FESTIVAL_DEFECTO,
  eventoActivo: true,
  seccionBoletos: true,
  creditos: "",
};

let actual: EstadoFestival = VALOR_INICIAL;
const oyentes = new Set<() => void>();

function fijar(nuevo: EstadoFestival) {
  actual = nuevo;
  oyentes.forEach((avisar) => avisar());
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}

const leerCliente = () => actual;
const leerServidor = () => VALOR_INICIAL;

export function FestivalProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let vivo = true;
    const leer = () => {
      fetch("/api/radio/festival", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            d: {
              festival?: Partial<FestivalDatos>;
              eventoActivo?: boolean;
              seccionBoletos?: boolean;
              creditos?: string;
            } | null,
          ) => {
            if (vivo && d?.festival) {
              fijar({
                festival: { ...FESTIVAL_DEFECTO, ...d.festival },
                eventoActivo: d.eventoActivo !== false,
                seccionBoletos: d.seccionBoletos !== false,
                creditos: d.creditos ?? "",
              });
            }
          },
        )
        .catch(() => undefined);
    };
    leer();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") leer();
    }, 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, []);

  return <>{children}</>;
}

export function useFestival(): EstadoFestival {
  return useSyncExternalStore(suscribir, leerCliente, leerServidor);
}

export function logoDeRadio(festival: FestivalDatos): string {
  return festival.logoUrl || LOGO_POR_DEFECTO;
}
