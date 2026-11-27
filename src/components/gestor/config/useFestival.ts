"use client";

import { useEffect, useRef, useState } from "react";
import {
  type BotonRadioId,
  type FestivalDatos,
  type ModoEvento,
} from "@/lib/festival";
import { pedirGestor } from "../api";
import { FESTIVAL_BASE } from "./comun";
import type { Aviso } from "./useAcceso";

export function cartelATexto(
  lista: { nombre: string; nivel: string }[],
): string {
  return lista
    .map((a) => (a.nivel === "titular" ? `* ${a.nombre}` : a.nombre))
    .join("\n");
}

export function textoACartelConNivel(texto: string) {
  return texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((l) => ({
      nombre: l.replace(/^\*\s*/, ""),
      nivel: (l.startsWith("* ") ? "titular" : "artista") as
        | "titular"
        | "artista",
    }));
}

export function isoAInput(iso: string): string {
  return iso && !Number.isNaN(Date.parse(iso)) ? iso.slice(0, 16) : "";
}

export function inputAIso(valor: string): string {
  return valor ? `${valor}:00` : "";
}

type RespFestival = {
  festival?: FestivalDatos;
  eventoActivo?: boolean;
};

export function useFestivalPanel(
  esDueno: boolean,
  sub: string,
  descarte: number,
) {
  const [datosFestival, setDatosFestival] =
    useState<FestivalDatos>(FESTIVAL_BASE);
  const [textoCartel, setTextoCartel] = useState("");
  const [festivalCargado, setFestivalCargado] = useState(false);
  const [guardandoFestival, setGuardandoFestival] = useState(false);
  const [avisoFestival, setAvisoFestival] = useState<Aviso | null>(null);
  const entradaLogo = useRef<HTMLInputElement>(null);
  const entradaLogoHeader = useRef<HTMLInputElement>(null);
  const entradaCartel = useRef<HTMLInputElement>(null);

  const fotoFestival = useRef("");

  const [previaAbierta, setPreviaAbierta] = useState(false);
  const [previaAncho, setPreviaAncho] = useState<"movil" | "escritorio">(
    "movil",
  );
  const [previaSello, setPreviaSello] = useState(0);

  const [miniPreviaAbierta, setMiniPreviaAbierta] = useState(false);

  const aplicarFestival = (datos: FestivalDatos) => {
    setDatosFestival(datos);
    setTextoCartel(cartelATexto(datos.cartelLista));
    fotoFestival.current = JSON.stringify({
      f: datos,
      t: cartelATexto(datos.cartelLista),
    });
  };

  const leerFestival = async () => {
    const res = await pedirGestor("/api/biblioteca/festival");
    if (!res?.ok) return;
    const data = (await res.json().catch(() => null)) as RespFestival | null;
    if (data?.festival) {
      const datos = data.festival;
      if (!datos.modoEvento) {
        datos.modoEvento =
          data.eventoActivo !== false ? "evento" : "sin-evento";
      }
      aplicarFestival(datos);
    }
  };

  useEffect(() => {
    if (!esDueno) {
      setFestivalCargado(true);
      return;
    }
    void leerFestival().then(() => setFestivalCargado(true));
  }, [esDueno]);

  useEffect(() => {
    if (descarte === 0) return;
    if (!esDueno) return;
    void leerFestival();
    setAvisoFestival(null);
  }, [descarte, esDueno]);

  useEffect(() => {
    if (sub !== "evento" && sub !== "apariencia" && sub !== "acerca") {
      setAvisoFestival(null);
    }
  }, [sub]);

  const cambiarFestival = (cambio: Partial<FestivalDatos>) => {
    setDatosFestival((datos) => ({ ...datos, ...cambio }));
    setAvisoFestival(null);
  };

  const alternarBotonRadio = (id: BotonRadioId) => {
    setDatosFestival((datos) => {
      const ocultos = new Set(datos.botonesOcultos ?? []);
      if (ocultos.has(id)) ocultos.delete(id);
      else ocultos.add(id);
      return { ...datos, botonesOcultos: [...ocultos] };
    });
    setAvisoFestival(null);
  };

  const guardarDatosFestival = async () => {
    setGuardandoFestival(true);
    setAvisoFestival(null);
    const cuerpo = {
      ...datosFestival,
      sobreParrafos: datosFestival.sobreParrafos.filter((p) => p.trim()),
      cartelLista: textoACartelConNivel(textoCartel),
    };
    const res = await pedirGestor("/api/biblioteca/festival", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    setGuardandoFestival(false);
    if (!res) {
      setAvisoFestival({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as RespFestival & {
      ok?: boolean;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoFestival({
        tipo: "error",
        texto: data.error ?? "No se pudo guardar.",
      });
      return;
    }
    if (data.festival) {
      const datos = data.festival.modoEvento
        ? data.festival
        : {
            ...data.festival,
            modoEvento: (data.eventoActivo !== false
              ? "evento"
              : "sin-evento") as ModoEvento,
          };
      aplicarFestival(datos);
    }

    if (previaAbierta) setPreviaSello(Date.now());
    setAvisoFestival({ tipo: "ok", texto: data.aviso ?? "Datos guardados." });
  };

  const subirImagenFestival = async (
    cual: "logo" | "cartel" | "logo-header",
    archivo: File,
  ) => {
    setAvisoFestival(null);
    const forma = new FormData();
    forma.append("imagen", archivo);
    const res = await pedirGestor(`/api/biblioteca/festival?cual=${cual}`, {
      method: "POST",
      body: forma,
    });
    if (!res) {
      setAvisoFestival({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      festival?: FestivalDatos;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoFestival({
        tipo: "error",
        texto: data.error ?? "No se pudo subir la imagen.",
      });
      return;
    }
    if (data.festival) {
      aplicarFestival(data.festival);
    }
    setAvisoFestival({
      tipo: "ok",
      texto: data.aviso ?? "Imagen actualizada.",
    });
  };

  const festivalSucio =
    esDueno &&
    festivalCargado &&
    fotoFestival.current !== "" &&
    fotoFestival.current !==
      JSON.stringify({ f: datosFestival, t: textoCartel });

  return {
    datosFestival,
    textoCartel,
    setTextoCartel,
    festivalCargado,
    guardandoFestival,
    avisoFestival,
    entradaLogo,
    entradaLogoHeader,
    entradaCartel,
    previaAbierta,
    setPreviaAbierta,
    previaAncho,
    setPreviaAncho,
    previaSello,
    setPreviaSello,
    miniPreviaAbierta,
    setMiniPreviaAbierta,
    cambiarFestival,
    alternarBotonRadio,
    guardarDatosFestival,
    subirImagenFestival,
    festivalSucio,
  };
}
