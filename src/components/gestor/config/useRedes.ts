"use client";

import { useEffect, useRef, useState } from "react";
import { adivinarIcono, type Red } from "@/lib/redes-compartir";
import { pedirGestor } from "../api";
import { filaValida } from "./comun";
import type { Aviso } from "./useAcceso";

export function useRedesPanel(
  esDueno: boolean,
  sub: string,
  recargar: number,
  alGuardar?: () => void,
) {
  const [redes, setRedes] = useState<Red[]>([]);
  const [redesCargadas, setRedesCargadas] = useState(false);
  const [guardandoRedes, setGuardandoRedes] = useState(false);
  const [avisoRedes, setAvisoRedes] = useState<Aviso | null>(null);

  const fotoRedes = useRef("");

  useEffect(() => {
    if (!esDueno) {
      setRedesCargadas(true);
      return;
    }
    pedirGestor("/api/biblioteca/redes").then(async (res) => {
      if (res?.ok) {
        const data = (await res.json().catch(() => null)) as {
          redes?: Red[];
        } | null;
        const lista = Array.isArray(data?.redes) ? data.redes : [];
        setRedes(lista);
        fotoRedes.current = JSON.stringify(lista);
      }
      setRedesCargadas(true);
    });
  }, [esDueno, recargar]);

  useEffect(() => {
    if (sub !== "redes") setAvisoRedes(null);
  }, [sub]);

  const cambiarRed = (i: number, cambio: Partial<Red>) => {
    setRedes((lista) =>
      lista.map((red, j) => {
        if (j !== i) return red;
        const nueva = { ...red, ...cambio };

        if (cambio.url !== undefined && red.icono === adivinarIcono(red.url)) {
          nueva.icono = adivinarIcono(nueva.url);
        }
        return nueva;
      }),
    );
    setAvisoRedes(null);
  };

  const filasInvalidas = redes.filter((r) => !filaValida(r)).length;

  const guardarRedes = async () => {
    if (filasInvalidas > 0) {
      setAvisoRedes({
        tipo: "error",
        texto:
          "Hay filas sin nombre o con enlace inválido (debe empezar con https://): corrígelas o quítalas antes de guardar.",
      });
      return;
    }
    setGuardandoRedes(true);
    setAvisoRedes(null);
    const res = await pedirGestor("/api/biblioteca/redes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ redes }),
    });
    setGuardandoRedes(false);
    if (!res) {
      setAvisoRedes({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      redes?: Red[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoRedes({
        tipo: "error",
        texto: data.error ?? "No se pudieron guardar los enlaces.",
      });
      return;
    }
    setRedes(data.redes ?? []);
    fotoRedes.current = JSON.stringify(data.redes ?? []);
    setAvisoRedes({
      tipo: "ok",
      texto:
        "Enlaces guardados: ya se ven en la radio y en los enlaces del festival.",
    });
    alGuardar?.();
  };

  const redesVisibles: Red[] = redes.filter(filaValida);

  return {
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
    redesSucio:
      esDueno && redesCargadas && fotoRedes.current !== JSON.stringify(redes),
  };
}
