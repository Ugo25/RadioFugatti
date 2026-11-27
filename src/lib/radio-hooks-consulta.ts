"use client";

import { useEffect, useState } from "react";

import { RADIO_CONFIG, apiConectada, type Cancion } from "./radio-config";
import { obtenerOyentes } from "./radio-senal";
import { pedirLetra, versionLetras, oyentesLetras } from "./radio-letras";

export function useOyentes(preview = false): number | null {
  const [n, setN] = useState<number | null>(null);

  useEffect(() => {
    if (!apiConectada()) return;
    let vivo = true;
    let timer: ReturnType<typeof setTimeout>;

    const consultar = async () => {
      const valor = await obtenerOyentes(!preview);
      if (vivo && valor !== null) setN(valor);
      if (vivo) timer = setTimeout(consultar, RADIO_CONFIG.oyentesCadaMs);
    };
    consultar();

    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [preview]);

  return n;
}

export function useLetra(cancion: Cancion | null): {
  lineas: string[] | null;
  cargando: boolean;
  instrumental: boolean;
} {
  const id = cancion?.id;

  const [version, setVersion] = useState(versionLetras);
  useEffect(() => {
    oyentesLetras.add(setVersion);
    return () => {
      oyentesLetras.delete(setVersion);
    };
  }, []);
  const [pedida, setPedida] = useState<{
    id: string;
    lineas: string[] | null;
    instrumental: boolean;
  } | null>(null);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    pedirLetra(id).then((resultado) => {
      if (vivo) setPedida({ id, ...resultado });
    });
    return () => {
      vivo = false;
    };
  }, [id, version]);

  if (!id) return { lineas: null, cargando: false, instrumental: false };
  if (cancion?.letra?.length)
    return { lineas: cancion.letra, cargando: false, instrumental: false };
  if (pedida?.id === id)
    return {
      lineas: pedida.lineas,
      cargando: false,
      instrumental: pedida.instrumental,
    };
  return { lineas: null, cargando: apiConectada(), instrumental: false };
}

