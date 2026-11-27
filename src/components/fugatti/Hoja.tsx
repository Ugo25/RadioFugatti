"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { logoDeRadio, useFestival } from "./FestivalProvider";

export function Hoja({
  id,
  abierto,
  alCerrar,
  titulo,
  subtitulo,
  children,
  pie,
  etiqueta,
  portada,
}: {
  id: string;
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
  pie?: React.ReactNode;
  etiqueta?: string;
  portada?: string;
}) {
  const { festival } = useFestival();
  const logo = logoDeRadio(festival);
  const ref = useRef<HTMLDialogElement>(null);

  const [imagenCaida, setImagenCaida] = useState(false);
  const imagenCabecera = portada ?? logo;

  useEffect(() => {
    setImagenCaida(false);
  }, [imagenCabecera]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (abierto && !dialog.open) {
      dialog.showModal();
    } else if (!abierto && dialog.open) {
      dialog.close();
    }
  }, [abierto]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const alTocar = (e: MouseEvent) => {
      if (e.target === dialog) dialog.close();
    };
    dialog.addEventListener("click", alTocar);
    return () => dialog.removeEventListener("click", alTocar);
  }, []);

  const cerrar = useCallback(() => ref.current?.close(), []);

  return (
    <dialog
      ref={ref}
      id={id}
      className="fugatti-hoja"
      aria-label={etiqueta ?? titulo}
      onClose={alCerrar}
    >
      <div className="fugatti-hoja-cabecera">
        {imagenCabecera && !imagenCaida ? (
          <img
            className="fugatti-hoja-portada"
            src={imagenCabecera}
            alt=""
            width={48}
            height={48}
            onError={() => setImagenCaida(true)}
          />
        ) : (
          <span
            className="fugatti-hoja-portada fugatti-hoja-portada-hueco"
            aria-hidden="true"
          />
        )}
        <div className="fugatti-hoja-texto">
          <p className="fugatti-hoja-titulo">{titulo}</p>
          {subtitulo ? (
            <p className="fugatti-hoja-artista">{subtitulo}</p>
          ) : null}
        </div>
        <button
          className="fugatti-hoja-cerrar"
          type="button"
          onClick={cerrar}
          aria-label={`Cerrar ${titulo.toLowerCase()}`}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="fugatti-hoja-cuerpo">{children}</div>
      {pie ? <div className="fugatti-hoja-pie">{pie}</div> : null}
    </dialog>
  );
}
