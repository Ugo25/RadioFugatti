"use client";

import { useEffect, useRef, useState } from "react";
import { cabeceraLlave } from "@/lib/llave-cliente";
import { pedirGestor } from "../api";
import type { InformeRespaldo } from "@/lib/respaldo";
import type { InformeImportacionCanciones } from "@/lib/respaldo-canciones";
import {
  type AjustesCopiasPanel,
  type EstadoCopiasPanel,
  type InfoCanciones,
} from "./comun";
import type { Aviso } from "./useAcceso";

export function useCopiasPanel(esDueno: boolean, sub: string) {
  const [estadoCopias, setEstadoCopias] = useState<EstadoCopiasPanel | null>(
    null,
  );
  const [guardandoCopias, setGuardandoCopias] = useState(false);
  const [avisoCopias, setAvisoCopias] = useState<Aviso | null>(null);

  const cargarEstadoCopias = async () => {
    const res = await pedirGestor("/api/biblioteca/copias");
    if (!res || !res.ok) return;
    setEstadoCopias((await res.json()) as EstadoCopiasPanel);
  };

  useEffect(() => {
    if (sub === "datos" && esDueno) void cargarEstadoCopias();
  }, [sub, esDueno]);

  useEffect(() => {
    if (sub !== "datos") setAvisoCopias(null);
  }, [sub]);

  const guardarAjustesCopias = async (cambios: Partial<AjustesCopiasPanel>) => {
    setGuardandoCopias(true);
    setAvisoCopias(null);
    const res = await pedirGestor("/api/biblioteca/copias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cambios),
    });
    setGuardandoCopias(false);
    if (!res || !res.ok) {
      setAvisoCopias({
        tipo: "error",
        texto: "No se pudieron guardar los ajustes: vuelve a entrar.",
      });
      return;
    }
    const datos = (await res.json()) as {
      ajustes: AjustesCopiasPanel;
      aviso?: string;
    };
    setEstadoCopias((prev) =>
      prev ? { ...prev, ajustes: datos.ajustes } : prev,
    );
    setAvisoCopias({ tipo: "ok", texto: datos.aviso ?? "Ajustes guardados." });
  };

  const hacerCopiaAhora = async () => {
    setGuardandoCopias(true);
    setAvisoCopias(null);
    const res = await pedirGestor("/api/biblioteca/copias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "hacer-ahora" }),
    });
    setGuardandoCopias(false);
    if (!res || !res.ok) {
      setAvisoCopias({ tipo: "error", texto: "La copia no se pudo hacer." });
      return;
    }
    const datos = (await res.json()) as { aviso?: string; error?: string };
    setAvisoCopias(
      datos.error
        ? { tipo: "error", texto: datos.error }
        : { tipo: "ok", texto: datos.aviso ?? "Copia hecha." },
    );
    void cargarEstadoCopias();
  };

  const borrarCopiaPanel = async (nombre: string) => {
    const res = await pedirGestor("/api/biblioteca/copias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "borrar", nombre }),
    });
    if (!res || !res.ok) {
      setAvisoCopias({
        tipo: "error",
        texto: "Esa copia ya no está o no se pudo borrar.",
      });
      return;
    }
    setAvisoCopias({ tipo: "ok", texto: "Copia borrada." });
    void cargarEstadoCopias();
  };

  return {
    estadoCopias,
    guardandoCopias,
    avisoCopias,
    guardarAjustesCopias,
    hacerCopiaAhora,
    borrarCopiaPanel,
  };
}

export function useRespaldoDatos(sub: string) {
  const [tokenDescarga, setTokenDescarga] = useState<string | null>(null);
  const entradaArchivo = useRef<HTMLInputElement>(null);
  const [importando, setImportando] = useState(false);
  const [informeImportacion, setInformeImportacion] =
    useState<InformeRespaldo | null>(null);
  const [avisoRespaldo, setAvisoRespaldo] = useState<Aviso | null>(null);

  useEffect(() => {
    if (sub !== "datos") setAvisoRespaldo(null);
  }, [sub]);

  const asegurarToken = async (): Promise<string | null> => {
    if (tokenDescarga) return tokenDescarga;
    const res = await pedirGestor(
      "/api/biblioteca/descarga-token?permiso=copias",
    );
    if (!res || !res.ok) {
      setAvisoRespaldo({
        tipo: "error",
        texto: "No se pudo preparar la descarga: vuelve a entrar.",
      });
      return null;
    }
    const datos = (await res.json()) as { token?: string };
    if (!datos?.token) {
      setAvisoRespaldo({
        tipo: "error",
        texto: "No se pudo preparar la descarga: vuelve a entrar.",
      });
      return null;
    }
    setTokenDescarga(datos.token);
    return datos.token;
  };

  const exportar = async () => {
    const token = await asegurarToken();
    if (!token) return;

    window.location.href = `/api/biblioteca?pase=${encodeURIComponent(token)}`;
  };

  const descargarRespaldo = async () => {
    const token = await asegurarToken();
    if (!token) return;

    window.location.href = `/api/biblioteca/respaldo?pase=${encodeURIComponent(token)}`;
  };

  const importarRespaldo = async (archivo: File) => {
    setImportando(true);
    setInformeImportacion(null);
    setAvisoRespaldo(null);
    const forma = new FormData();
    forma.append("respaldo", archivo);
    const res = await pedirGestor("/api/biblioteca/respaldo", {
      method: "POST",
      body: forma,
    });
    setImportando(false);
    if (!res) {
      setAvisoRespaldo({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      informe?: InformeRespaldo;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.informe) {
      setAvisoRespaldo({
        tipo: "error",
        texto: data.error ?? "No se pudo restaurar la copia de datos.",
      });
      return;
    }
    setInformeImportacion(data.informe);
  };

  return {
    entradaArchivo,
    importando,
    informeImportacion,
    avisoRespaldo,
    exportar,
    descargarRespaldo,
    importarRespaldo,
  };
}

export function useRespaldoCanciones(sub: string) {
  const [infoCanciones, setInfoCanciones] = useState<InfoCanciones | null>(
    null,
  );
  const [cargandoInfo, setCargandoInfo] = useState(false);
  const [subiendoCanciones, setSubiendoCanciones] = useState(false);
  const [progresoCanciones, setProgresoCanciones] = useState(0);
  const [informeCanciones, setInformeCanciones] =
    useState<InformeImportacionCanciones | null>(null);
  const [avisoCanciones, setAvisoCanciones] = useState<Aviso | null>(null);
  const entradaCanciones = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (sub !== "datos") setAvisoCanciones(null);
  }, [sub]);

  // La info trae los topes (partes y subida): se necesita en cuanto entras
  // a la pestaña para poder avisar antes de una subida que se va a cortar.
  useEffect(() => {
    if (sub === "datos") void cargarInfoCanciones();
  }, [sub]);

  const cargarInfoCanciones = async () => {
    setCargandoInfo(true);
    setAvisoCanciones(null);
    const res = await pedirGestor("/api/biblioteca/respaldo-canciones?info=1");
    setCargandoInfo(false);
    if (!res) {
      setAvisoCanciones({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setAvisoCanciones({
        tipo: "error",
        texto: data.error ?? "No se pudo medir la biblioteca.",
      });
      return;
    }
    setInfoCanciones((await res.json()) as InfoCanciones);
  };

  const importarCanciones = (archivo: File) => {
    // Detrás de Cloudflare el túnel corta las subidas grandes a medio camino:
    // mejor avisar antes de empezar que dejar la barra congelada sin explicación.
    if (
      infoCanciones?.detrasDeProxy &&
      infoCanciones.subidaMaxMB &&
      archivo.size > infoCanciones.subidaMaxMB * 1024 * 1024
    ) {
      setSubiendoCanciones(false);
      setInformeCanciones(null);
      setAvisoCanciones({
        tipo: "error",
        texto: `Ese archivo pesa ${Math.round(archivo.size / 1024 / 1024)} MB y detrás de Cloudflare solo se pueden subir ${infoCanciones.subidaMaxMB} MB por archivo: el túnel corta la subida a medio camino y se queda atorada. Descarga la copia con los botones «Descargar parte» y sube esas partes tal cual salieron.`,
      });
      return;
    }
    setSubiendoCanciones(true);
    setProgresoCanciones(0);
    setInformeCanciones(null);
    setAvisoCanciones(null);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/biblioteca/respaldo-canciones");

    xhr.setRequestHeader("X-Nombre-Archivo", archivo.name.slice(0, 120));
    for (const [nombre, valor] of Object.entries(cabeceraLlave())) {
      xhr.setRequestHeader(nombre, valor);
    }
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setProgresoCanciones(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      setSubiendoCanciones(false);
      let data: {
        ok?: boolean;
        informe?: InformeImportacionCanciones;
        error?: string;
      } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {}
      if (xhr.status !== 200 || !data.ok || !data.informe) {
        let texto = data.error ?? "No se pudo restaurar la copia de canciones.";
        if (!data.error && xhr.status === 413) {
          texto = `El archivo pasa del tope de subida (${infoCanciones?.subidaMaxMB ?? 95} MB detrás de Cloudflare): usa las partes que genera la app («Descargar parte»).`;
        } else if (
          xhr.status === 524 ||
          xhr.status === 522 ||
          xhr.status === 504
        ) {
          texto =
            "El servidor tardó demasiado en procesar y el túnel cortó la espera (Cloudflare corta a los 100 segundos): restaura con partes más pequeñas o desde una conexión más rápida.";
        }
        setAvisoCanciones({ tipo: "error", texto });
        return;
      }
      setInformeCanciones(data.informe);
      setInfoCanciones(null);
    };
    xhr.onerror = () => {
      setSubiendoCanciones(false);
      setAvisoCanciones({
        tipo: "error",
        texto: infoCanciones?.detrasDeProxy
          ? "La subida se cortó a medio camino. Detrás de Cloudflare solo se pueden subir archivos de ~95 MB o menos: usa las partes que genera la app («Descargar parte»)."
          : "No se pudo subir el archivo (¿se cortó la conexión?).",
      });
    };
    xhr.send(archivo);
  };

  return {
    infoCanciones,
    cargandoInfo,
    cargarInfoCanciones,
    subiendoCanciones,
    progresoCanciones,
    informeCanciones,
    avisoCanciones,
    entradaCanciones,
    importarCanciones,
  };
}
