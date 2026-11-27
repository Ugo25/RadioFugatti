"use client";

import { useEffect, useState } from "react";
import { pedirGestor } from "../api";
import type { ConfigResp, PinTemporalResp } from "./comun";

export type Aviso = { tipo: "ok" | "error"; texto: string };

export function useConfiguracionBase() {
  const [config, setConfig] = useState<ConfigResp | null>(null);
  useEffect(() => {
    pedirGestor("/api/biblioteca/config").then(async (res) => {
      if (res?.ok) setConfig((await res.json()) as ConfigResp);
    });
  }, []);
  return { config, setConfig };
}

import type { Dispatch, SetStateAction } from "react";

export function usePinTemporal(
  config: ConfigResp | null,
  setConfig: Dispatch<SetStateAction<ConfigResp | null>>,
  sub: string,
) {
  const pinTemporal = config?.pinTemporal;
  const [duracion, setDuracion] = useState(24);
  const [codigoPropio, setCodigoPropio] = useState("");
  const [manipulandoPin, setManipulandoPin] = useState(false);
  const [avisoPin, setAvisoPin] = useState<Aviso | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [tikTak, setTikTak] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTikTak((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (sub !== "acceso") setAvisoPin(null);
  }, [sub]);

  const accionPin = async (cuerpo: Record<string, unknown>) => {
    setManipulandoPin(true);
    setAvisoPin(null);
    const res = await pedirGestor("/api/biblioteca/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    setManipulandoPin(false);
    if (!res) {
      setAvisoPin({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      pinTemporal?: PinTemporalResp;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoPin({
        tipo: "error",
        texto: data.error ?? "No se pudo guardar el PIN temporal.",
      });
      return;
    }
    setConfig((c) => (c ? { ...c, pinTemporal: data.pinTemporal } : c));
    setAvisoPin({ tipo: "ok", texto: data.aviso ?? "PIN temporal guardado." });
    setCodigoPropio("");
  };

  const copiarCodigo = async () => {
    const codigo = pinTemporal?.codigo;
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  };

  return {
    pinTemporal: pinTemporal ?? null,
    duracion,
    setDuracion,
    codigoPropio,
    setCodigoPropio,
    manipulandoPin,
    avisoPin,
    copiado,
    copiarCodigo,
    tikTak,
    accionPin,
  };
}
