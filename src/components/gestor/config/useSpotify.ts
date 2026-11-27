"use client";

import { useEffect, useState } from "react";
import { pedirGestor } from "../api";
import type { SpotifyPanel } from "./comun";

export function useSpotifyPanel(esDueno: boolean, sub: string) {
  const [spotify, setSpotify] = useState<SpotifyPanel | null>(null);
  const [clientId, setClientId] = useState("");
  const [secreto, setSecreto] = useState("");
  const [probando, setProbando] = useState(false);
  const [guardandoSpotify, setGuardandoSpotify] = useState(false);
  const [avisoSpotify, setAvisoSpotify] = useState<{
    tipo: "ok" | "error" | "info";
    texto: string;
  } | null>(null);

  useEffect(() => {
    if (!esDueno) return;
    pedirGestor("/api/biblioteca/integraciones").then(async (res) => {
      if (!res?.ok) return;
      const data = (await res.json().catch(() => null)) as {
        spotify?: SpotifyPanel;
      } | null;
      if (data?.spotify) {
        setSpotify(data.spotify);
        setClientId(data.spotify.clientId ?? "");
      }
    });
  }, [esDueno]);

  useEffect(() => {
    if (sub !== "integraciones") setAvisoSpotify(null);
  }, [sub]);

  const probarSpotify = async () => {
    setProbando(true);
    setAvisoSpotify(null);
    const res = await pedirGestor("/api/biblioteca/integraciones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        clientId.trim() && secreto.trim() ? { clientId, secreto } : {},
      ),
    });
    setProbando(false);
    if (!res) {
      setAvisoSpotify({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      detalle?: string;
      error?: string;
    };
    setAvisoSpotify({
      tipo: data.ok ? "ok" : "error",
      texto: data.detalle ?? data.error ?? "No se pudo probar la conexión.",
    });
  };

  const guardarCredencialesSpotify = async () => {
    setGuardandoSpotify(true);
    setAvisoSpotify(null);
    const res = await pedirGestor("/api/biblioteca/integraciones", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, secreto }),
    });
    setGuardandoSpotify(false);
    if (!res) {
      setAvisoSpotify({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      spotify?: SpotifyPanel;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoSpotify({
        tipo: "error",
        texto: data.error ?? "No se pudieron guardar las credenciales.",
      });
      return;
    }
    if (data.spotify) setSpotify(data.spotify);
    setSecreto("");
    setAvisoSpotify({
      tipo: "ok",
      texto: data.aviso ?? "Credenciales guardadas.",
    });
  };

  const borrarCredencialesSpotify = async () => {
    setGuardandoSpotify(true);
    setAvisoSpotify(null);
    const res = await pedirGestor("/api/biblioteca/integraciones", {
      method: "DELETE",
    });
    setGuardandoSpotify(false);
    if (!res) {
      setAvisoSpotify({
        tipo: "error",
        texto: "Tu acceso expiró: vuelve a entrar.",
      });
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      spotify?: SpotifyPanel;
      aviso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      setAvisoSpotify({
        tipo: "error",
        texto: data.error ?? "No se pudieron borrar.",
      });
      return;
    }
    if (data.spotify) setSpotify(data.spotify);
    setSecreto("");
    setAvisoSpotify({
      tipo: "ok",
      texto: data.aviso ?? "Credenciales borradas.",
    });
  };

  return {
    spotify,
    clientId,
    setClientId,
    secreto,
    setSecreto,
    probando,
    guardandoSpotify,
    avisoSpotify,
    probarSpotify,
    guardarCredencialesSpotify,
    borrarCredencialesSpotify,
  };
}
