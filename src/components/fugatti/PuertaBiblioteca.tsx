"use client";

import { useFestival, logoDeRadio } from "./FestivalProvider";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { guardarToken } from "@/lib/llave-cliente";
import {
  ArrowLeft,
  AtSign,
  CheckCircle2,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  LibraryBig,
  Loader2,
  LockKeyhole,
  UserRound,
} from "lucide-react";

type PropsPuerta = {
  titulo: string;
  subtitulo: string;
  alEntrar: (exigeCambioPin?: boolean) => void | Promise<void>;
};

const CONFIRMACION_MS = 500;

export function PuertaEspera({
  texto = "Abriendo la puerta…",
}: {
  texto?: string;
}) {
  return (
    <main className="carga">
      <div className="carga-fondo" aria-hidden="true" />
      <div className="carga-pastilla" role="status">
        <Loader2 className="puerta-girando" aria-hidden="true" />
        <p>{texto}</p>
      </div>
    </main>
  );
}

export function PuertaBiblioteca({ titulo, subtitulo, alEntrar }: PropsPuerta) {
  const { festival } = useFestival();
  const logo = logoDeRadio(festival);

  const nombreMarca = (festival.nombre || "Fugatti").replace(
    /^(radio|raddio)\s+/i,
    "",
  );
  const [modo, setModo] = useState<"cuenta" | "pin">("cuenta");

  const [pin, setPin] = useState("");
  const [verPin, setVerPin] = useState(false);

  const [identidad, setIdentidad] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [verContrasena, setVerContrasena] = useState(false);

  const [entrando, setEntrando] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");

  const campoRef = useRef<HTMLDivElement | null>(null);
  const entradaRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const previo = meta?.getAttribute("content") ?? null;
    if (meta) meta.setAttribute("content", "#09090b");
    return () => {
      if (meta && previo) meta.setAttribute("content", previo);
    };
  }, []);

  useEffect(() => {
    entradaRef.current?.focus();
  }, [modo]);

  const sacudir = () => {
    campoRef.current?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(7px)" },
        { transform: "translateX(-5px)" },
        { transform: "translateX(5px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 420, easing: "ease-in-out" },
    );
  };

  const entrar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (entrando || listo) return;
    if (modo === "pin" && !pin) return;
    if (modo === "cuenta" && (!identidad || !contrasena)) return;
    setEntrando(true);
    setError("");
    try {
      const res = await fetch("/api/biblioteca/sesion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          modo === "pin" ? { pin } : { identidad, contrasena },
        ),
      });
      if (res.ok) {
        let exigeCambioPin = false;
        try {
          const data = (await res.json()) as {
            token?: string;
            quien?: { requiereCambioPin?: boolean };
          };
          if (data.token) guardarToken(data.token);
          exigeCambioPin = data.quien?.requiereCambioPin === true;
        } catch {}
        setListo(true);
        await new Promise((r) => setTimeout(r, CONFIRMACION_MS));
        await alEntrar(exigeCambioPin);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setError(
        data?.error ??
          (modo === "pin"
            ? "PIN incorrecto."
            : "Cuenta o contraseña incorrecta."),
      );
      sacudir();
      entradaRef.current?.focus();
      entradaRef.current?.select();
    } catch {
      setError("No se pudo conectar con el servidor. Revisa tu internet.");
      sacudir();
    } finally {
      setEntrando(false);
    }
  };

  const cambiarModo = (nuevo: "pin" | "cuenta") => {
    if (entrando || listo) return;
    setModo(nuevo);
    setError("");
  };

  return (
    <main className="puerta">
      <div className="puerta-fondo" aria-hidden="true">
        <div
          className="puerta-fondo-capa"
          style={{ backgroundImage: `url(${logo})` }}
        />
      </div>

      <header className="puerta-marca">
        <img className="puerta-logo" src={logo} alt="" width={96} height={96} />
        <h1 className="puerta-wordmark">
          <span className="puerta-inicial">{nombreMarca[0]}</span>
          {nombreMarca.slice(1)}
        </h1>
        <p className="puerta-marca-linea">Panel de control</p>
      </header>

      <section className="puerta-tarjeta" aria-labelledby="puerta-titulo">
        <header className="puerta-encabezado">
          <div className="puerta-candado" aria-hidden="true">
            <LockKeyhole />
          </div>
          <div>
            <h2 className="puerta-titulo" id="puerta-titulo">
              {titulo}
            </h2>
            <p className="puerta-sub">{subtitulo}</p>
          </div>
        </header>

        <div
          className="puerta-tabs"
          role="tablist"
          aria-label="Manera de entrar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modo === "cuenta"}
            className={
              modo === "cuenta" ? "puerta-tab puerta-tab-activa" : "puerta-tab"
            }
            onClick={() => cambiarModo("cuenta")}
          >
            <UserRound aria-hidden="true" />
            Cuenta
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === "pin"}
            className={
              modo === "pin" ? "puerta-tab puerta-tab-activa" : "puerta-tab"
            }
            onClick={() => cambiarModo("pin")}
          >
            <KeyRound aria-hidden="true" />
            PIN
          </button>
        </div>

        <form className="puerta-forma" onSubmit={entrar}>
          {modo === "pin" ? (
            <>
              <label className="puerta-etiqueta" htmlFor="puerta-pin">
                PIN
              </label>
              <p className="puerta-modo-nota">
                El PIN que te dieron sirve para VER la radio y su biblioteca;
                para administrar hace falta cuenta y contraseña.
              </p>
              <div
                className={`puerta-campo${error ? " puerta-campo-error" : ""}`}
                ref={campoRef}
              >
                <KeyRound className="puerta-campo-icono" aria-hidden="true" />
                <input
                  id="puerta-pin"
                  className="puerta-pin"
                  ref={entradaRef}
                  type={verPin ? "text" : "password"}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="••••••"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    if (error) setError("");
                  }}
                  aria-describedby={error ? "puerta-error" : undefined}
                  disabled={listo}
                />
                <button
                  type="button"
                  className="puerta-ojo"
                  onClick={() => setVerPin((v) => !v)}
                  aria-label={verPin ? "Ocultar el PIN" : "Mostrar el PIN"}
                  aria-pressed={verPin}
                  disabled={listo}
                >
                  {verPin ? (
                    <EyeOff aria-hidden="true" />
                  ) : (
                    <Eye aria-hidden="true" />
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="puerta-etiqueta" htmlFor="puerta-identidad">
                Correo o usuario
              </label>
              <div
                className={`puerta-campo${error ? " puerta-campo-error" : ""}`}
                ref={campoRef}
              >
                <AtSign className="puerta-campo-icono" aria-hidden="true" />
                <input
                  id="puerta-identidad"
                  ref={entradaRef}
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="correo o usuario"
                  value={identidad}
                  onChange={(e) => {
                    setIdentidad(e.target.value);
                    if (error) setError("");
                  }}
                  aria-describedby={error ? "puerta-error" : undefined}
                  disabled={listo}
                />
              </div>

              <label className="puerta-etiqueta" htmlFor="puerta-contrasena">
                Contraseña
              </label>
              <div
                className={`puerta-campo${error ? " puerta-campo-error" : ""}`}
              >
                <LockKeyhole
                  className="puerta-campo-icono"
                  aria-hidden="true"
                />
                <input
                  id="puerta-contrasena"
                  type={verContrasena ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Tu contraseña"
                  value={contrasena}
                  onChange={(e) => {
                    setContrasena(e.target.value);
                    if (error) setError("");
                  }}
                  aria-describedby={error ? "puerta-error" : undefined}
                  disabled={listo}
                />
                <button
                  type="button"
                  className="puerta-ojo"
                  onClick={() => setVerContrasena((v) => !v)}
                  aria-label={
                    verContrasena
                      ? "Ocultar la contraseña"
                      : "Mostrar la contraseña"
                  }
                  aria-pressed={verContrasena}
                  disabled={listo}
                >
                  {verContrasena ? (
                    <EyeOff aria-hidden="true" />
                  ) : (
                    <Eye aria-hidden="true" />
                  )}
                </button>
              </div>
            </>
          )}

          <button
            className="puerta-boton"
            type="submit"
            disabled={
              entrando ||
              listo ||
              (modo === "pin" ? !pin : !identidad || !contrasena)
            }
          >
            {entrando || listo ? (
              <Loader2 className="puerta-girando" aria-hidden="true" />
            ) : (
              <LibraryBig aria-hidden="true" />
            )}
            {listo
              ? "Abriendo…"
              : entrando
                ? "Verificando…"
                : "Entrar al panel"}
          </button>

          {error ? (
            <p className="puerta-error" role="alert" id="puerta-error">
              <CircleAlert aria-hidden="true" />
              {error}
            </p>
          ) : null}
          {listo ? (
            <p className="puerta-exito" role="status">
              <CheckCircle2 aria-hidden="true" />
              ¡Correcto! Abriendo el panel…
            </p>
          ) : null}
        </form>
      </section>

      <Link className="puerta-volver" href="/">
        <ArrowLeft aria-hidden="true" />
        Volver a la radio
      </Link>
      <p className="puerta-nota">
        Al entrar, tu acceso queda abierto en este dispositivo: 30 días con tu
        cuenta; menos si entraste con un PIN de lectura.
      </p>
    </main>
  );
}
