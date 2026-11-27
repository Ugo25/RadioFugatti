"use client";

import { useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { cabeceraLlave, guardarToken } from "@/lib/llave-cliente";

export function PantallaCambioPin({
  alCambiar,
  onSalir,
}: {
  alCambiar: () => void;
  onSalir: () => void;
}) {
  const [nuevo, setNuevo] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [aviso, setAviso] = useState<{
    tipo: "ok" | "error";
    texto: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cambiar = async () => {
    if (nuevo.trim().length < 4) {
      setAviso({
        tipo: "error",
        texto: "El PIN nuevo lleva al menos 4 caracteres.",
      });
      return;
    }
    if (nuevo !== confirmacion) {
      setAviso({
        tipo: "error",
        texto: "Los dos PIN no coinciden: escríbelos otra vez.",
      });
      return;
    }
    setEnviando(true);
    setAviso(null);
    const res = await fetch("/api/biblioteca/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...cabeceraLlave() },
      body: JSON.stringify({
        accion: "cambiarPinRescate",
        nuevo: nuevo.trim(),
      }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      aviso?: string;
      error?: string;
    };
    if (!res || !res.ok || !data.ok) {
      setEnviando(false);
      setAviso({
        tipo: "error",
        texto: data?.error ?? "No se pudo cambiar el PIN.",
      });
      return;
    }

    if (data.token) guardarToken(data.token);
    setEnviando(false);
    setAviso({
      tipo: "ok",
      texto: data.aviso ?? "PIN cambiado: abriendo el panel…",
    });
    setTimeout(alCambiar, 400);
  };

  return (
    <div className="panel-cambio-pin">
      <div className="panel-tarjeta" aria-label="Cambio de PIN obligatorio">
        <h2 className="panel-tarjeta-titulo">
          <KeyRound aria-hidden="true" />
          Cambia el PIN antes de continuar
        </h2>
        <p className="panel-config-nota">
          Entraste con el <strong>PIN inicial</strong> que trae la instalación.
          Por seguridad hay que fijar uno propio antes de usar el panel: elige
          uno nuevo (de 4 a 32 caracteres, sin espacios) y confírmalo. Después
          te recomendamos crear una cuenta con contraseña en Configuración.
        </p>
        <div className="panel-edicion">
          <div className="panel-campo">
            <label htmlFor="pin-nuevo-1">PIN nuevo</label>
            <input
              id="pin-nuevo-1"
              type="password"
              autoComplete="new-password"
              value={nuevo}
              onChange={(e) => setNuevo(e.target.value)}
            />
          </div>
          <div className="panel-campo">
            <label htmlFor="pin-nuevo-2">Confirma el PIN nuevo</label>
            <input
              id="pin-nuevo-2"
              type="password"
              autoComplete="new-password"
              value={confirmacion}
              onChange={(e) => setConfirmacion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void cambiar();
              }}
            />
          </div>
        </div>
        <div className="panel-config-pin-acciones">
          <button
            className="panel-boton panel-boton-primario"
            type="button"
            disabled={enviando || !nuevo || !confirmacion}
            onClick={() => void cambiar()}
          >
            <KeyRound aria-hidden="true" />
            {enviando ? "Guardando…" : "Guardar PIN nuevo"}
          </button>
          <button className="panel-boton" type="button" onClick={onSalir}>
            <LogOut aria-hidden="true" />
            Salir
          </button>
        </div>
        {aviso ? (
          <p
            className={`panel-config-aviso${aviso.tipo === "error" ? " panel-config-aviso-error" : ""}`}
          >
            {aviso.texto}
          </p>
        ) : null}
      </div>
    </div>
  );
}
