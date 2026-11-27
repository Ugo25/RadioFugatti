"use client";

import { useEffect, useState } from "react";
import { pedirGestor } from "../api";
import type { Quien } from "../tipos";
import type { Aviso } from "./useAcceso";

export function useMiCuenta(quien: Quien | null, sub: string) {
  const [miNombre, setMiNombre] = useState("");
  const [miCorreo, setMiCorreo] = useState("");
  const [miUsuario, setMiUsuario] = useState("");
  const [miActual, setMiActual] = useState("");
  const [miNueva, setMiNueva] = useState("");
  const [manipulandoMiCuenta, setManipulandoMiCuenta] = useState(false);
  const [miCuentaAviso, setMiCuentaAviso] = useState<Aviso | null>(null);

  useEffect(() => {
    if (quien?.tipo !== "cuenta") return;
    let vivo = true;
    void (async () => {
      const res = await pedirGestor("/api/biblioteca/mi-cuenta");
      if (!res?.ok || !vivo) return;
      const data = (await res.json()) as {
        cuenta?: { nombre?: string; correo?: string; usuario?: string };
      };
      if (!vivo) return;
      setMiNombre(data.cuenta?.nombre ?? "");
      setMiCorreo(data.cuenta?.correo ?? "");
      setMiUsuario(data.cuenta?.usuario ?? "");
    })();
    return () => {
      vivo = false;
    };
  }, [quien?.tipo, quien?.nombre]);

  useEffect(() => {
    if (sub !== "acceso") setMiCuentaAviso(null);
  }, [sub]);

  const guardarMiCuenta = async () => {
    setManipulandoMiCuenta(true);
    setMiCuentaAviso(null);
    const res = await pedirGestor("/api/biblioteca/mi-cuenta", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nombre: miNombre.trim() || undefined,
        correo: miCorreo.trim() || undefined,
        usuario: miUsuario.trim() || undefined,
        contrasenaActual: miActual || undefined,
        nuevaContrasena: miNueva || undefined,
      }),
    });
    setManipulandoMiCuenta(false);
    if (!res) {
      setMiCuentaAviso({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setMiCuentaAviso({
        tipo: "error",
        texto: data.error ?? "No se pudo guardar.",
      });
      return;
    }
    setMiActual("");
    setMiNueva("");
    setMiCuentaAviso({ tipo: "ok", texto: "Tus datos quedaron guardados." });
  };

  return {
    miNombre,
    setMiNombre,
    miCorreo,
    setMiCorreo,
    miUsuario,
    setMiUsuario,
    miActual,
    setMiActual,
    miNueva,
    setMiNueva,
    manipulandoMiCuenta,
    miCuentaAviso,
    guardarMiCuenta,
  };
}

export function useAccionAcceso(
  setConfig: (c: import("./comun").ConfigResp | null) => void,
  sub: string,
) {
  const [manipulandoAcceso, setManipulandoAcceso] = useState(false);
  const [avisoAcceso, setAvisoAcceso] = useState<Aviso | null>(null);
  const [confirmarDesactivar, setConfirmarDesactivar] = useState(false);
  const [pinNuevo, setPinNuevo] = useState("");
  const [pinNuevo2, setPinNuevo2] = useState("");

  useEffect(() => {
    if (sub !== "acceso") setAvisoAcceso(null);
  }, [sub]);

  const accionAcceso = async (cuerpo: Record<string, unknown>) => {
    setManipulandoAcceso(true);
    setAvisoAcceso(null);
    const res = await pedirGestor("/api/biblioteca/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    setManipulandoAcceso(false);
    if (!res) {
      setAvisoAcceso({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return null;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoAcceso({
        tipo: "error",
        texto: data.error ?? "No se pudo guardar el cambio.",
      });
      return null;
    }

    const fresco = await pedirGestor("/api/biblioteca/config");
    if (fresco?.ok) setConfig((await fresco.json()) as import("./comun").ConfigResp);
    setAvisoAcceso({ tipo: "ok", texto: data.aviso ?? "Cambio guardado." });
    return data;
  };

  const reactivarPin = async () => {
    if (pinNuevo.trim().length < 4) {
      setAvisoAcceso({
        tipo: "error",
        texto: "El PIN nuevo lleva al menos 4 caracteres.",
      });
      return;
    }
    if (pinNuevo !== pinNuevo2) {
      setAvisoAcceso({
        tipo: "error",
        texto: "Los dos PIN no coinciden: escríbelos otra vez.",
      });
      return;
    }
    const data = await accionAcceso({
      accion: "cambiarPinRescate",
      nuevo: pinNuevo.trim(),
    });
    if (data) {
      setPinNuevo("");
      setPinNuevo2("");
    }
  };

  return {
    manipulandoAcceso,
    avisoAcceso,
    confirmarDesactivar,
    setConfirmarDesactivar,
    pinNuevo,
    setPinNuevo,
    pinNuevo2,
    setPinNuevo2,
    accionAcceso,
    reactivarPin,
  };
}
