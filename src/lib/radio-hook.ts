"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  RADIO_CONFIG,
  TEXTOS,
  apiConectada,
  type Cancion,
  type EstadoSenal,
  type Silencio,
} from "./radio-config";
import { conTope, pedirSenal } from "./radio-senal";
import { invalidarLetras } from "./radio-letras";

declare global {
  interface Window {
    __fugattiRadioAudio?: HTMLAudioElement;
  }
}





const MS_SALTABLE = 4_000;

const TOLERANCIA_SEG = 3;


const FINO_SEG = 0.5;


const MS_RECHAZO = 1_500;

const MS_ARRANQUE = 5_000;
const MS_DESCARGA_FALLBACK = 45_000;
const {
  topeSinDatosMs: MS_SIN_DATOS,
  topeSituarMs: MS_SITUAR,
  topeDescargaMs: MS_DESCARGA,
} = RADIO_CONFIG;



const fuenteDe = new WeakMap<HTMLAudioElement, string>();
const memoriaDe = new WeakMap<HTMLAudioElement, string>();

function liberarMemoria(el: HTMLAudioElement) {
  const url = memoriaDe.get(el);
  if (!url) return;
  memoriaDe.delete(el);
  URL.revokeObjectURL(url);
}

function asignarFuente(
  el: HTMLAudioElement,
  fuente: string,
  memoria?: string,
) {
  liberarMemoria(el);
  if (memoria) memoriaDe.set(el, memoria);
  fuenteDe.set(el, fuente);
  el.src = memoria ?? fuente;
  el.load();
}

const mismaFuente = (el: HTMLAudioElement, fuente: string) =>
  fuenteDe.get(el) === fuente;





const WAV_SILENCIO =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

function desbloquearReproduccion(el: HTMLAudioElement, forzar = false) {


  if (el.src && !forzar) return;
  el.src = WAV_SILENCIO;
  const fuente = el.src;
  try {
    void el.play().then(
      () => {
        if (el.src === fuente) el.pause();
      },
      () => {},
    );
  } catch {}
}





async function descargarEnMemoria(
  url: string,
  senal?: AbortSignal,
  alProgresar?: (recibidos: number, total: number | null) => void,
  topeMs = MS_DESCARGA,
): Promise<string | null> {
  const ctrl = new AbortController();
  const alAbandonar = () => ctrl.abort();
  senal?.addEventListener("abort", alAbandonar, { once: true });
  if (senal?.aborted) ctrl.abort();


  let sinDatos = setTimeout(alAbandonar, MS_SIN_DATOS);
  const tope = setTimeout(alAbandonar, topeMs);
  const liberar = () => {
    clearTimeout(sinDatos);
    clearTimeout(tope);
    senal?.removeEventListener("abort", alAbandonar);
  };



  const traer = async (conRango: boolean): Promise<string | null> => {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: conRango ? { Range: "bytes=0-" } : undefined,
    });
    if (!res.ok || !res.body) return null;
    const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
    const largo =
      (total && Number(total[1])) ||
      Number(res.headers.get("content-length")) ||
      null;
    const trozos: BlobPart[] = [];
    let recibidos = 0;
    const lector = res.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
      recibidos += value.byteLength;
      alProgresar?.(recibidos, largo);
      clearTimeout(sinDatos);
      sinDatos = setTimeout(alAbandonar, MS_SIN_DATOS);
    }

    if (largo !== null && recibidos !== largo) return null;
    return URL.createObjectURL(
      new Blob(trozos, {
        type: res.headers.get("content-type") ?? "audio/mpeg",
      }),
    );
  };
  try {
    return (await traer(true)) ?? (await traer(false));
  } catch (error) {
    if (ctrl.signal.aborted) return null;
    throw error;
  } finally {
    liberar();
  }
}

function saltableHasta(el: HTMLAudioElement, segundo: number): boolean {
  try {
    const rangos = el.seekable;
    for (let i = 0; i < rangos.length; i++) {
      if (segundo >= rangos.start(i) && segundo <= rangos.end(i)) return true;
    }
  } catch {}
  return false;
}

function descargadoHasta(el: HTMLAudioElement, segundo: number): boolean {
  try {
    const rangos = el.buffered;
    for (let i = 0; i < rangos.length; i++) {
      if (segundo >= rangos.start(i) && segundo <= rangos.end(i)) return true;
    }
  } catch {}
  return false;
}


const CON_DATOS = [
  "progress",
  "loadedmetadata",
  "loadeddata",
  "canplay",
  "seeked",
  "durationchange",
];










const MS_ESPERA_RELEVO = 15_000;
const MS_REINTENTO_RELEVO = 500;
const MS_COLCHON_RELEVO = 2_000;
const MS_TOPE_RELEVO = 15_000;
const TOLERANCIA_INICIO_MS = 5_000;


const MS_ESPERA_RESERVA = 2_000;

type Espera = "paso" | "sin-datos" | "plazo" | "fallo" | "cortada";

function mismaReproduccion(
  pista: Cancion,
  idActual: string,
  inicioActual: number | null,
): boolean {
  if (pista.id !== idActual) return false;
  const inicioNuevo = pista.empezoISO ? Date.parse(pista.empezoISO) : NaN;
  if (
    inicioActual === null ||
    !Number.isFinite(inicioActual) ||
    !Number.isFinite(inicioNuevo)
  ) {
    return true;
  }
  return Math.abs(inicioNuevo - inicioActual) < TOLERANCIA_INICIO_MS;
}

function senalAnteriorALaReproduccionActual(
  pista: Cancion,
  inicioActual: number | null,
): boolean {
  if (inicioActual === null || !pista.empezoISO) return false;
  const inicioNuevo = Date.parse(pista.empezoISO);
  return (
    Number.isFinite(inicioNuevo) &&
    inicioNuevo < inicioActual - TOLERANCIA_INICIO_MS
  );
}

function pistaSiguienteEnVivo(actual: Cancion | null): Cancion | null {
  const siguiente = actual?.siguiente;
  if (!siguiente) return null;
  const inicioActual = actual.empezoISO ? Date.parse(actual.empezoISO) : NaN;
  const inicioSiguiente =
    Number.isFinite(inicioActual) &&
    typeof actual.duracionSeg === "number" &&
    actual.duracionSeg > 0
      ? inicioActual + actual.duracionSeg * 1000
      : Date.now();
  return {
    ...siguiente,
    empezoISO: new Date(inicioSiguiente).toISOString(),
    origen: "biblioteca",
  };
}







type Situado =
  | "listo"
  | "sin-saltos"
  | "sin-datos"
  | "plazo"
  | "fallo"
  | "sin-punto"
  | "cortada";







function esperarA(
  el: HTMLAudioElement,
  eventos: string[],
  ms: number,
  senal: AbortSignal,
  limite: number,
  fijo = false,
): Promise<Espera> {
  return new Promise((resolver) => {
    if (senal.aborted) {
      resolver("cortada");
      return;
    }
    let fin: Espera | null = null;
    let sinDatos: ReturnType<typeof setTimeout>;
    let alLimite: ReturnType<typeof setTimeout>;
    const oyentes: { tipo: string; oyente: () => void }[] = [];
    const terminar = (razon: Espera) => {
      if (fin) return;
      fin = razon;
      clearTimeout(sinDatos);
      clearTimeout(alLimite);
      senal.removeEventListener("abort", alAbandonar);
      for (const { tipo, oyente } of oyentes) el.removeEventListener(tipo, oyente);
      resolver(razon);
    };
    const alAbandonar = () => terminar("cortada");
    const escuchar = (tipo: string, oyente: () => void) => {
      el.addEventListener(tipo, oyente);
      oyentes.push({ tipo, oyente });
    };

    for (const tipo of eventos) escuchar(tipo, () => terminar("paso"));

    escuchar("error", () => terminar("fallo"));
    if (!fijo) {

      for (const tipo of CON_DATOS) {
        if (eventos.includes(tipo)) continue;
        escuchar(tipo, () => {
          clearTimeout(sinDatos);
          sinDatos = setTimeout(() => terminar("sin-datos"), ms);
        });
      }
    }
    senal.addEventListener("abort", alAbandonar, { once: true });
    alLimite = setTimeout(
      () => terminar("plazo"),
      Math.max(0, limite - Date.now()),
    );
    sinDatos = setTimeout(() => terminar("sin-datos"), ms);
  });
}

export function useRadio(preview = false) {
  const conectada = apiConectada();
  const [cancion, setCancionEstado] = useState<Cancion | null>(null);
  const [sonando, setSonando] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [silencio, setSilencio] = useState<Silencio | null>(null);

  const sonandoRef = useRef(false);
  const pausaDeseadaRef = useRef(false);
  const pistaCargadaRef = useRef("");
  const transicionPendienteRef = useRef(false);
  const transicionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  const terminadaRef = useRef(false);
  const viviendoRef = useRef(false);
  const vivirRef = useRef<() => void>(() => {});
  const cancionRef = useRef<Cancion | null>(null);
  const senalRecibidaMsRef = useRef<number | null>(null);
  const ocultoDesdeRef = useRef<number | null>(null);
  const reconectarFuenteRef = useRef(false);
  const setCancion = useCallback((nueva: Cancion | null) => {
    cancionRef.current = nueva;
    senalRecibidaMsRef.current = nueva ? Date.now() : null;
    setCancionEstado(nueva);
  }, []);

  const despertarRef = useRef<() => void>(() => {});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const desconectarAudioRef = useRef<(() => void) | null>(null);
  const cortadaPorSilencioRef = useRef(false);
  const reintentoRedRef = useRef(false);

  const empezoMsRef = useRef<number | null>(null);
  const duracionRef = useRef(0);
  const saltoInternoRef = useRef(0);

  const operacionRef = useRef<AbortController | null>(null);
  const cargandoRef = useRef(false);
  const posicionandoRef = useRef(false);

  const sinSaltosRef = useRef(false);

  const posicionViva = useCallback((): number | null => {
    if (empezoMsRef.current === null) return null;
    const objetivo = (Date.now() - empezoMsRef.current) / 1000;
    const tope =
      duracionRef.current > 0
        ? duracionRef.current - 1
        : Number.MAX_SAFE_INTEGER;
    return Math.max(0, Math.min(objetivo, tope));
  }, []);

  const fijarPista = useCallback(
    (empezoISO: string | undefined, duracionSeg: number | undefined) => {
      empezoMsRef.current = empezoISO ? Date.parse(empezoISO) : null;
      duracionRef.current =
        typeof duracionSeg === "number" && duracionSeg > 0 ? duracionSeg : 0;
    },
    [],
  );

  const moverA = useCallback((el: HTMLAudioElement, segundo: number) => {
    saltoInternoRef.current = Date.now();
    try {
      el.currentTime = segundo;
    } catch {}
  }, []);

  const marcarSonando = useCallback(() => {
    pausaDeseadaRef.current = false;
    cortadaPorSilencioRef.current = false;
    reintentoRedRef.current = false;
    terminadaRef.current = false;
    if (!sonandoRef.current) {
      sonandoRef.current = true;
      setSonando(true);
    }
    setAviso("");
  }, []);

  const conectarEventos = useCallback(
    (el: HTMLAudioElement) => {
      const alReproducir = () => {

        if (
          audioRef.current !== el ||
          posicionandoRef.current ||
          pausaDeseadaRef.current
        ) {
          return;
        }
        marcarSonando();
      };
      const alPausar = () => {
        if (audioRef.current !== el) return;
        if (sonandoRef.current) {
          sonandoRef.current = false;
          setSonando(false);
        }
      };
      const alTerminar = () => {
        if (
          audioRef.current !== el ||
          pausaDeseadaRef.current ||
          cortadaPorSilencioRef.current ||
          !el.ended
        ) {
          return;
        }
        sonandoRef.current = false;
        setSonando(false);
        terminadaRef.current = true;
        if (viviendoRef.current) {
          transicionPendienteRef.current = true;
          return;
        }
        vivirRef.current();
      };
      const alBuscar = () => {
        if (audioRef.current !== el || posicionandoRef.current) return;
        if (Date.now() - saltoInternoRef.current < 500) return;
        const vivo = posicionViva();
        if (vivo === null) return;
        if (Math.abs(el.currentTime - vivo) > 2.5) moverA(el, vivo);
      };
      const alFallar = () => {
        if (
          audioRef.current !== el ||
          cargandoRef.current ||
          posicionandoRef.current ||
          pausaDeseadaRef.current ||
          cortadaPorSilencioRef.current ||
          !pistaCargadaRef.current ||
          fuenteDe.get(el) !== cancionRef.current?.audioUrl
        ) {
          return;
        }
        const error = el.error;
        if (error?.code !== 2 || reintentoRedRef.current) return;
        reintentoRedRef.current = true;
        console.warn(
          "[radio] fallo de red en el audio; se vuelve a consultar la señal:",
          error.message,
        );
        sonandoRef.current = false;
        setSonando(false);
        vivirRef.current();
      };

      el.addEventListener("play", alReproducir);
      el.addEventListener("pause", alPausar);
      el.addEventListener("ended", alTerminar);
      el.addEventListener("seeking", alBuscar);
      el.addEventListener("error", alFallar);

      return () => {
        el.removeEventListener("play", alReproducir);
        el.removeEventListener("pause", alPausar);
        el.removeEventListener("ended", alTerminar);
        el.removeEventListener("seeking", alBuscar);
        el.removeEventListener("error", alFallar);
      };
    },
    [marcarSonando, moverA, posicionViva],
  );

  const obtenerAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = window.__fugattiRadioAudio ?? new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    if (!desconectarAudioRef.current) {
      desconectarAudioRef.current = conectarEventos(audioRef.current);
    }

    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      const acciones: MediaSessionAction[] = [
        "seekbackward",
        "seekforward",
        "seekto",
        "previoustrack",
        "nexttrack",
      ];
      for (const accion of acciones) {
        try {
          navigator.mediaSession.setActionHandler(accion, () => {});
        } catch {}
      }
    }
    return audioRef.current;
  }, [conectarEventos]);









  const reservaRef = useRef<{
    id: string;
    url: string;
    blob: string;
    bajando: boolean;
    control: AbortController | null;
  } | null>(null);

  const soltarElemento = useCallback((el: HTMLAudioElement) => {
    try {
      el.pause();
      el.removeAttribute("src");
      el.load();
    } catch {}
    liberarMemoria(el);
    fuenteDe.delete(el);
  }, []);

  const soltarReserva = useCallback(() => {
    const reserva = reservaRef.current;
    if (!reserva) return;
    reserva.control?.abort();
    if (reserva.blob) URL.revokeObjectURL(reserva.blob);
    reservaRef.current = null;
  }, []);

  const precargar = useCallback(
    (id: string, url: string) => {
      if (!id || !url) return;



      if (!sonandoRef.current || cargandoRef.current) return;
      if (id === pistaCargadaRef.current) return;
      if (audioRef.current && mismaFuente(audioRef.current, url)) return;



      const actual = reservaRef.current;
      if (actual?.id === id && (actual.blob || actual.bajando)) return;
      const previa = actual;
      if (previa) {
        previa.control?.abort();
        if (previa.blob) URL.revokeObjectURL(previa.blob);
      }
      const control = new AbortController();
      const nueva = { id, url, blob: "", bajando: true, control };
      reservaRef.current = nueva;



      descargarEnMemoria(url, control.signal)
        .then((blob) => {
          if (reservaRef.current !== nueva) {
            if (blob) URL.revokeObjectURL(blob);
            return;
          }
          nueva.bajando = false;
          if (!blob) return;
          nueva.blob = blob;
        })
        .catch(() => {
          if (reservaRef.current === nueva) {
            nueva.bajando = false;
          }

        });
    },
    [],
  );

  const cortarPorSilencio = useCallback(
    (estado: Silencio) => {
      operacionRef.current?.abort();
      transicionPendienteRef.current = false;
      if (transicionTimerRef.current) clearTimeout(transicionTimerRef.current);
      transicionTimerRef.current = null;
      setSilencio(estado);
      setCancion(null);
      setAviso(
        estado.mensaje ??
          (estado.motivo === "nocturno"
            ? TEXTOS.silencioNocturnoAviso
            : TEXTOS.senalNoDisponible),
      );
      const el = audioRef.current;
      if (el) {
        cortadaPorSilencioRef.current = true;
        el.muted = false;
        if (!el.paused) el.pause();
      }
    },
    [],
  );






  const posicionarEnVivo = useCallback(
    async (
      el: HTMLAudioElement,
      vigente: () => boolean,
      senal: AbortSignal,
    ): Promise<Situado> => {
      if (!vigente()) return "cortada";
      if (posicionViva() === null) return "sin-punto";
      const enElPunto = () => {
        const vivo = posicionViva();
        return (
          vivo !== null &&
          !el.seeking &&
          Math.abs(el.currentTime - vivo) <= TOLERANCIA_SEG
        );
      };

      if (!el.paused && enElPunto()) return "listo";

      setIniciando(true);
      setAviso(TEXTOS.sintonizando);
      el.muted = true;
      const limite = Date.now() + MS_SITUAR;



      const arranco = await Promise.race([
        el.play().then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(true), MS_RECHAZO)),
      ]);
      if (!vigente()) return "cortada";

      if (el.readyState < 1) {

        if (el.error) return "fallo";

        const espera = await esperarA(
          el,
          ["loadedmetadata"],
          arranco ? MS_SIN_DATOS : MS_SALTABLE,
          senal,
          limite,
          !arranco,
        );
        if (!vigente() || espera === "cortada") return "cortada";
        if (espera === "fallo") return "fallo";
        if (el.readyState < 1) {
          return espera === "plazo" ? "plazo" : "sin-datos";
        }
      }






      for (let intento = 0; intento < 3; intento++) {
        if (!vigente()) return "cortada";
        const vivo = posicionViva();
        if (vivo === null) return "sin-punto";
        const retraso = vivo - el.currentTime;
        if (Math.abs(retraso) <= TOLERANCIA_SEG) {



          if (
            retraso <= FINO_SEG ||
            !saltableHasta(el, vivo) ||
            !descargadoHasta(el, vivo)
          ) {
            return "listo";
          }
        } else if (intento === 0) {



          let resto = MS_SALTABLE;
          while (resto > 0 && !saltableHasta(el, posicionViva() ?? 0)) {
            const empieza = Date.now();
            const espera = await esperarA(
              el,
              ["progress", "loadeddata", "canplay", "durationchange"],
              resto,
              senal,
              limite,
            );
            resto -= Date.now() - empieza;
            if (!vigente() || espera === "cortada") return "cortada";
            if (espera === "fallo") return "fallo";
          }
        }
        const destino = posicionViva() ?? 0;



        const salto = esperarA(
          el,
          ["seeked"],
          MS_SIN_DATOS,
          senal,
          limite,
        );
        moverA(el, destino);
        const espera = await salto;
        if (!vigente() || espera === "cortada") return "cortada";
        if (espera === "plazo") return "plazo";
        if (espera === "sin-datos") return "sin-datos";
        if (espera === "fallo") return "fallo";
      }
      const vivo = posicionViva();
      return vivo !== null && Math.abs(el.currentTime - vivo) <= TOLERANCIA_SEG
        ? "listo"
        : "sin-saltos";
    },
    [moverA, posicionViva],
  );



  const sonarBiblioteca = useCallback(
    async (url: string, id = "") => {

      const control = new AbortController();
      operacionRef.current?.abort();
      operacionRef.current = control;
      const vigente = () =>
        !control.signal.aborted && !pausaDeseadaRef.current;
      cargandoRef.current = true;

      const alProgresar = (recibidos: number, total: number | null) => {
        if (!vigente()) return;
        const porcentaje =
          total !== null && total > 0
            ? Math.floor((recibidos / total) * 100)
            : null;
        setAviso(
          porcentaje === null
            ? TEXTOS.descargando
            : `${TEXTOS.descargando} ${porcentaje}%`,
        );
      };

      const situar = async (el: HTMLAudioElement): Promise<Situado> => {
        if (operacionRef.current !== control || !vigente()) return "cortada";
        posicionandoRef.current = true;
        try {
          return await posicionarEnVivo(el, vigente, control.signal);
        } finally {
          if (operacionRef.current === control) posicionandoRef.current = false;
        }
      };

      try {
        const el = obtenerAudio();
        const reconectarFuente = reconectarFuenteRef.current;
        const usarReservaLista = () => {
          const reserva = reservaRef.current;
          if (reserva?.id !== id || reserva.url !== url || !reserva.blob) {
            return false;
          }
          reservaRef.current = null;
          asignarFuente(el, reserva.url, reserva.blob);
          reconectarFuenteRef.current = false;
          return true;
        };

        const reserva = reservaRef.current;
        if (reserva && reserva.id === id && !reserva.blob && reserva.bajando) {
          for (let i = 0; i < MS_ESPERA_RESERVA / 100; i++) {
            if (!vigente()) return;
            if (reservaRef.current !== reserva) break;
            if (reserva.blob || !reserva.bajando) break;
            await new Promise((r) => setTimeout(r, 100));
          }
        }
        const lista = reservaRef.current;
        const reutilizandoFuente =
          mismaFuente(el, url) &&
          !el.error &&
          !el.ended &&
          !reconectarFuente;
        if (lista && lista.id === id && lista.url === url && lista.blob) {
          usarReservaLista();
        } else {
          if (lista && (lista.id !== id || lista.url !== url)) soltarReserva();
          if (!mismaFuente(el, url) || el.error || el.ended || reconectarFuente) {
            const memoria = sinSaltosRef.current
              ? await descargarEnMemoria(
                  url,
                  control.signal,
                  alProgresar,
                  MS_DESCARGA_FALLBACK,
                )
              : null;
            if (!vigente()) {
              if (memoria) URL.revokeObjectURL(memoria);
              return;
            }
            asignarFuente(el, url, memoria ?? undefined);
            reconectarFuenteRef.current = false;
          }
        }

        let situado = await situar(el);

        if (
          ((situado === "fallo" && el.error?.code === 2) ||
            (situado === "sin-datos" && !reutilizandoFuente)) &&
          !memoriaDe.get(el)
        ) {
          asignarFuente(el, url);
          situado = await situar(el);
        }

        if (
          situado !== "listo" &&
          !memoriaDe.get(el) &&
          usarReservaLista()
        ) {
          situado = await situar(el);
        }

        if (
          situado === "sin-saltos" &&
          !memoriaDe.get(el)
        ) {
          const reservaEnCurso = reservaRef.current;
          if (
            reservaEnCurso?.id === id &&
            reservaEnCurso.url === url &&
            reservaEnCurso.bajando
          ) {
            setAviso(TEXTOS.descargando);
            for (
              let i = 0;
              i < MS_DESCARGA_FALLBACK / 100;
              i++
            ) {
              if (!vigente()) return;
              if (reservaRef.current !== reservaEnCurso) break;
              if (reservaEnCurso.blob || !reservaEnCurso.bajando) break;
              await new Promise((r) => setTimeout(r, 100));
            }
            if (!vigente()) return;
            if (usarReservaLista()) {
              sinSaltosRef.current = true;
              situado = await situar(el);
            } else {
              if (reservaRef.current === reservaEnCurso) soltarReserva();
              situado = "sin-datos";
            }
          } else {
            if (reservaRef.current?.id === id) soltarReserva();
            const memoria = await descargarEnMemoria(
              url,
              control.signal,
              alProgresar,
              MS_DESCARGA_FALLBACK,
            );
            if (!vigente()) {
              if (memoria) URL.revokeObjectURL(memoria);
              return;
            }
            if (memoria) {
              sinSaltosRef.current = true;
              asignarFuente(el, url, memoria);
              situado = await situar(el);
            }
          }
        }

        if (operacionRef.current !== control) return;
        el.muted = false;
        if (pausaDeseadaRef.current || cortadaPorSilencioRef.current) {
          if (!el.paused) el.pause();
          if (pausaDeseadaRef.current && el.readyState < 1) soltarElemento(el);
          return;
        }
        if (situado !== "listo") {
          if (!el.paused) el.pause();
          sonandoRef.current = false;
          setSonando(false);
          if (reservaRef.current?.id === id) soltarReserva();
          if (situado === "sin-datos" || situado === "fallo")
            soltarElemento(el);
          setAviso(
            situado === "sin-datos" || situado === "plazo"
              ? TEXTOS.tarda
              : TEXTOS.falloReproductor,
          );
          return;
        }
        if (reservaRef.current?.id === id) soltarReserva();
        const arranco = await Promise.race([
          el.play().then(
            () => true,
            () => false,
          ),
          new Promise<boolean>((r) => setTimeout(() => r(false), MS_ARRANQUE)),
        ]);
        if (operacionRef.current !== control) return;
        if (!arranco) {
          if (!el.paused) el.pause();
          sonandoRef.current = false;
          setSonando(false);
          setAviso(TEXTOS.tarda);
          return;
        }
        marcarSonando();
      } catch {
        if (!control.signal.aborted) {
          sonandoRef.current = false;
          setSonando(false);
          setAviso(TEXTOS.falloReproductor);
        }
      } finally {
        if (operacionRef.current === control) {
          posicionandoRef.current = false;
          cargandoRef.current = false;
          setIniciando(false);
        }
      }
    },
    [
      obtenerAudio,
      marcarSonando,
      posicionarEnVivo,
      soltarElemento,
      soltarReserva,
    ],
  );

  const vivir = useCallback(async () => {
    if (viviendoRef.current) {
      if (terminadaRef.current) transicionPendienteRef.current = true;
      return;
    }
    viviendoRef.current = true;
    const control = new AbortController();
    operacionRef.current?.abort();
    operacionRef.current = control;
    cargandoRef.current = true;
    setIniciando(true);
    if (!terminadaRef.current) setAviso(TEXTOS.conectando);
    try {
      const mismaVuelta = (pista: Cancion) =>
        mismaReproduccion(
          pista,
          pistaCargadaRef.current,
          empezoMsRef.current,
        );
      const actual = cancionRef.current;
      const recibidaMs = senalRecibidaMsRef.current;
      const ahoraMs = Date.now();
      const inicioMs = actual?.empezoISO
        ? Date.parse(actual.empezoISO)
        : NaN;
      const restanteMs =
        Number.isFinite(inicioMs) && actual?.duracionSeg
          ? inicioMs + actual.duracionSeg * 1000 - ahoraMs
          : 0;
      const edadSenalMs =
        recibidaMs === null ? Number.POSITIVE_INFINITY : ahoraMs - recibidaMs;
      const siguienteAlTermino = terminadaRef.current
        ? pistaSiguienteEnVivo(actual)
        : null;
      const mantenerPistaActual = Boolean(
        actual?.audioUrl &&
          pistaCargadaRef.current &&
          !pausaDeseadaRef.current &&
          !terminadaRef.current &&
          !reconectarFuenteRef.current &&
          mismaReproduccion(
            actual,
            pistaCargadaRef.current,
            empezoMsRef.current,
          ),
      );
      const senalEnCache = Boolean(
        actual?.audioUrl &&
        edadSenalMs >= 0 &&
        edadSenalMs <= 5_000 &&
        restanteMs > 15_000 &&
        !terminadaRef.current,
      );
      let resultado: EstadoSenal;
      if (mantenerPistaActual && actual) {
        resultado = { tipo: "cancion", cancion: actual };
      } else if (siguienteAlTermino) {
        resultado = { tipo: "cancion", cancion: siguienteAlTermino };
      } else if (senalEnCache && actual) {
        resultado = { tipo: "cancion", cancion: actual };
      } else {
        resultado = await pedirSenal(control.signal);
      }
      for (let intento = 0; intento < 2; intento++) {
        if (
          control.signal.aborted ||
          (resultado.tipo !== "sinRespuesta" && resultado.tipo !== "apagada")
        ) {
          break;
        }
        await new Promise((r) => setTimeout(r, 500 * (intento + 1)));
        if (control.signal.aborted) return;
        resultado = await pedirSenal(control.signal);
      }
      const alTermino =
        resultado.tipo === "cancion" &&
        mismaVuelta(resultado.cancion) &&
        terminadaRef.current;
      if (alTermino && !control.signal.aborted) {
        const topeAbsolutoMs = Date.now() + MS_TOPE_RELEVO;
        let finalMs = Math.min(
          Date.now() + MS_ESPERA_RELEVO,
          topeAbsolutoMs,
        );
        let reintentos = 0;
        while (
          resultado.tipo === "cancion" &&
          mismaVuelta(resultado.cancion) &&
          !control.signal.aborted &&
          Date.now() < finalMs
        ) {
          await new Promise((r) => setTimeout(r, MS_REINTENTO_RELEVO));
          resultado = await pedirSenal(control.signal);
          if (
            resultado.tipo === "cancion" &&
            mismaVuelta(resultado.cancion) &&
            resultado.cancion.empezoISO &&
            resultado.cancion.duracionSeg
          ) {
            const restanteMs =
              resultado.cancion.duracionSeg * 1000 -
              (Date.now() - Date.parse(resultado.cancion.empezoISO));
            if (restanteMs > 0) {
              const nuevoTope = Math.min(
                Date.now() + restanteMs + MS_COLCHON_RELEVO,
                topeAbsolutoMs,
              );
              if (nuevoTope > finalMs) finalMs = nuevoTope;
            }
          }
          if (resultado.tipo === "sinRespuesta") {
            if (++reintentos >= 3) break;
          } else {
            reintentos = 0;
          }
        }
      }
      if (control.signal.aborted) return;
      if (
        terminadaRef.current &&
        resultado.tipo === "cancion" &&
        mismaVuelta(resultado.cancion)
      ) {
        setAviso(TEXTOS.tarda);
        return;
      }
      if (resultado.tipo === "sinRespuesta" && !control.signal.aborted) {
        resultado = await pedirSenal(control.signal);
      }
      if (resultado.tipo === "silencio") {
        cortarPorSilencio(resultado);
        return;
      }
      if (resultado.tipo === "sinRespuesta") {
        setAviso(resultado.motivo === "red" ? TEXTOS.falloRed : TEXTOS.tarda);
        return;
      }
      const alAire = resultado.tipo === "cancion" ? resultado.cancion : null;
      if (!alAire?.audioUrl) {
        setSilencio(null);
        setAviso(TEXTOS.senalFuera);
        return;
      }
      setSilencio(null);

      pistaCargadaRef.current = alAire.id;
      terminadaRef.current = false;
      transicionPendienteRef.current = false;
      pausaDeseadaRef.current = false;
      fijarPista(alAire.empezoISO, alAire.duracionSeg);

      setCancion(alAire);
      await sonarBiblioteca(alAire.audioUrl, alAire.id);
      if (alAire.siguienteId && alAire.siguienteUrl) {
        precargar(alAire.siguienteId, alAire.siguienteUrl);
      }
    } catch {
      if (!control.signal.aborted) setAviso(TEXTOS.falloRed);
    } finally {
      const repetirTransicion = transicionPendienteRef.current;
      transicionPendienteRef.current = false;
      viviendoRef.current = false;
      if (operacionRef.current === control) {
        cargandoRef.current = false;
        setIniciando(false);
      }
      if (repetirTransicion && !pausaDeseadaRef.current) {
        transicionTimerRef.current = setTimeout(() => {
          transicionTimerRef.current = null;
          if (!pausaDeseadaRef.current && !cortadaPorSilencioRef.current) {
            vivirRef.current();
          }
        }, 0);
      }
    }
  }, [cortarPorSilencio, fijarPista, precargar, sonarBiblioteca]);

  vivirRef.current = () => void vivir();

  const alternar = useCallback(() => {
    try {
      localStorage.removeItem("fugatti-toque-temprano");
    } catch {}
    if (preview) return;
    const audio = obtenerAudio();
    desbloquearReproduccion(audio, reconectarFuenteRef.current);
    if (cargandoRef.current) {
      if (reconectarFuenteRef.current) {
        pausaDeseadaRef.current = false;
        transicionPendienteRef.current = viviendoRef.current;
        operacionRef.current?.abort();
        audio.pause();
        sonandoRef.current = false;
        setSonando(false);
        setAviso(TEXTOS.conectando);
        if (!viviendoRef.current) void vivir();
        return;
      }
      pausaDeseadaRef.current = true;
      operacionRef.current?.abort();
      audio.pause();
      setAviso("");
      return;
    }
    if (sonandoRef.current) {
      pausaDeseadaRef.current = true;
      transicionPendienteRef.current = false;
      if (transicionTimerRef.current) clearTimeout(transicionTimerRef.current);
      transicionTimerRef.current = null;
      audio.pause();
      sonandoRef.current = false;
      setSonando(false);
    } else {
      pausaDeseadaRef.current = false;
      reintentoRedRef.current = false;
      if (
        !reconectarFuenteRef.current &&
        fuenteDe.has(audio) &&
        !audio.error
      ) {
        void audio.play().catch(() => {});
      }
      void vivir();
    }
  }, [vivir, obtenerAudio, preview]);

  useEffect(() => {
    if (!conectada) return;
    let vivo = true;
    let numeroConsulta = 0;
    let timer: ReturnType<typeof setTimeout>;

    const programar = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(consultar, ms);
    };

    const consultar = async () => {
      const consulta = ++numeroConsulta;
      const operacionAlConsultar = operacionRef.current;
      const cargandoAlConsultar =
        viviendoRef.current || cargandoRef.current;
      const pistaAlConsultar = pistaCargadaRef.current;
      const inicioAlConsultar = empezoMsRef.current;
      const resultado = await pedirSenal();
      if (!vivo || consulta !== numeroConsulta) return;
      if (resultado.tipo === "sinRespuesta") {
        programar(5_000);
        return;
      }
      if (resultado.tipo === "silencio") {
        cortarPorSilencio(resultado);

        programar(15_000);
        return;
      }
      if (
        cargandoAlConsultar ||
        viviendoRef.current ||
        cargandoRef.current ||
        operacionAlConsultar !== operacionRef.current ||
        pistaAlConsultar !== pistaCargadaRef.current ||
        inicioAlConsultar !== empezoMsRef.current
      ) {
        programar(5_000);
        return;
      }
      setSilencio(null);
      if (resultado.tipo === "cancion") {
        const nueva = resultado.cancion;
        const actual = cancionRef.current;
        const mantenerPistaActual = Boolean(
          actual?.audioUrl &&
            pistaCargadaRef.current &&
            !pausaDeseadaRef.current &&
            !terminadaRef.current &&
            !reconectarFuenteRef.current &&
            mismaReproduccion(
              actual,
              pistaCargadaRef.current,
              empezoMsRef.current,
            ),
        );
        if (
          mantenerPistaActual &&
          !mismaReproduccion(
            nueva,
            pistaCargadaRef.current,
            empezoMsRef.current,
          )
        ) {
          programar(RADIO_CONFIG.maximoMs);
          return;
        }
        if (
          (sonandoRef.current || cargandoRef.current) &&
          senalAnteriorALaReproduccionActual(nueva, empezoMsRef.current)
        ) {
          programar(1_200);
          return;
        }
        setCancion(nueva);

        if (!sonandoRef.current && !cargandoRef.current) setAviso("");

        if (nueva.siguienteId && nueva.siguienteUrl) {
          precargar(nueva.siguienteId, nueva.siguienteUrl);
        }

        if (
          cortadaPorSilencioRef.current &&
          audioRef.current &&
          !pausaDeseadaRef.current
        ) {
          cortadaPorSilencioRef.current = false;
          vivirRef.current();
        }
        let espera: number = RADIO_CONFIG.sinDatosMs;
        if (nueva.duracionSeg && nueva.empezoISO) {
          const restante =
            nueva.duracionSeg * 1000 -
            (Date.now() - new Date(nueva.empezoISO).getTime()) +
            1200;
          espera = Math.max(1200, restante);
        }
        programar(Math.min(espera, RADIO_CONFIG.maximoMs));
        return;
      }
      setCancion(null);
      programar(RADIO_CONFIG.sinDatosMs);
    };

    despertarRef.current = () => {
      clearTimeout(timer);
      void consultar();
    };

    consultar();
    const alVolver = () => {
      if (document.visibilityState === "hidden") {
        ocultoDesdeRef.current = Date.now();
        return;
      }
      if (document.visibilityState !== "visible") return;
      const ocultoDesde = ocultoDesdeRef.current;
      ocultoDesdeRef.current = null;
      const audio = audioRef.current;
      if (
        ocultoDesde !== null &&
        Date.now() - ocultoDesde > 10_000 &&
        pistaCargadaRef.current &&
        !pausaDeseadaRef.current &&
        audio &&
        (audio.paused ||
          audio.error !== null ||
          audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE)
      ) {
        reconectarFuenteRef.current = true;
        if (cargandoRef.current) operacionRef.current?.abort();
        sonandoRef.current = false;
        setSonando(false);
        setAviso(TEXTOS.tarda);
      }
      clearTimeout(timer);
      consultar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearTimeout(timer);
      despertarRef.current = () => {};
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [conectada, cortarPorSilencio, precargar]);

  useEffect(() => {
    if (!conectada) return;

    let vivo = true;
    let desde = 0;
    let inicializada = false;
    let sellosPrevios: Record<string, number> = {};
    const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

    const paso = async () => {
      while (vivo) {
        const pedido = await conTope(
          RADIO_CONFIG.topeCambiosMs,
          undefined,
          async (senal) => {
            const res = await fetch(
              `/api/radio/cambios${inicializada ? `?desde=${desde}` : ""}`,
              { cache: "no-store", signal: senal },
            );
            if (!res.ok) return null;
            return (await res.json()) as {
              version?: number;
              cambios?: Record<string, number>;
            };
          },
        );
        if (!vivo) return;
        const datos = pedido.estado === "ok" ? pedido.valor : null;


        if (!datos) {
          await dormir(5_000);
          continue;
        }
        const sellos = datos.cambios ?? {};
        let refrescarSenal = false;
        for (const [clave, sello] of Object.entries(sellos)) {
          if (!inicializada || sellosPrevios[clave] === undefined) continue;
          if (sello === sellosPrevios[clave]) continue;
          if (clave === "letras") invalidarLetras();
          else refrescarSenal = true;
        }
        sellosPrevios = sellos;
        desde = datos.version ?? 0;
        inicializada = true;
        if (refrescarSenal) despertarRef.current();
      }
    };

    void paso();
    return () => {
      vivo = false;
    };
  }, [conectada]);

  useEffect(() => {
    if (!conectada) return;

    const vela = setInterval(() => {
      if (!cortadaPorSilencioRef.current) return;
      (async () => {
        try {
          const resultado = await pedirSenal();
          if (resultado.tipo !== "cancion" || !resultado.cancion.audioUrl)
            return;
          cortadaPorSilencioRef.current = false;
          setSilencio(null);
          setCancion(resultado.cancion);
          if (!pausaDeseadaRef.current) vivirRef.current();
        } catch {}
      })();
    }, 15_000);
    return () => clearInterval(vela);
  }, [conectada]);

  useEffect(() => {
    if (!conectada) return;
    const anclar = setInterval(() => {
      if (cargandoRef.current || posicionandoRef.current) return;
      if (!pistaCargadaRef.current || !sonandoRef.current) return;
      if (pausaDeseadaRef.current) return;
      const el = audioRef.current;
      if (!el || el.paused) return;
      (async () => {
        try {
          const resultado = await pedirSenal();
          if (resultado.tipo === "silencio") {
            cortarPorSilencio(resultado);
            return;
          }
          if (resultado.tipo !== "cancion") return;
          const senal = resultado.cancion;
          if (!senal.audioUrl || !senal.empezoISO) return;
          if (
            senalAnteriorALaReproduccionActual(senal, empezoMsRef.current)
          ) {
            return;
          }

          const mismaPistaEnAudio = mismaReproduccion(
            senal,
            pistaCargadaRef.current,
            empezoMsRef.current,
          );
          if (!mismaPistaEnAudio) {
            if (!el.ended && !terminadaRef.current) return;
            pistaCargadaRef.current = senal.id;
            terminadaRef.current = false;
            fijarPista(senal.empezoISO, senal.duracionSeg);
            await sonarBiblioteca(senal.audioUrl, senal.id);
            return;
          }

          if (senal.siguienteId && senal.siguienteUrl) {
            precargar(senal.siguienteId, senal.siguienteUrl);
          }
          fijarPista(senal.empezoISO, senal.duracionSeg);
          const objetivoMs = Date.now() - new Date(senal.empezoISO).getTime();



          if (Math.abs(el.currentTime * 1000 - objetivoMs) > 8_000) {
            await sonarBiblioteca(fuenteDe.get(el) ?? senal.audioUrl, senal.id);
          }
        } catch {}
      })();
    }, 25_000);
    return () => clearInterval(anclar);
  }, [
    conectada,
    sonarBiblioteca,
    cortarPorSilencio,
    fijarPista,
    precargar,
  ]);

  useEffect(() => {
    if (!conectada || !cancion?.id) return;
    if (viviendoRef.current || cargandoRef.current) return;
    if (
      !pistaCargadaRef.current ||
      pausaDeseadaRef.current ||
      cortadaPorSilencioRef.current
    ) {
      return;
    }
    if (
      senalAnteriorALaReproduccionActual(cancion, empezoMsRef.current) ||
      mismaReproduccion(
        cancion,
        pistaCargadaRef.current,
        empezoMsRef.current,
      )
    ) {
      return;
    }
    if (!cancion.audioUrl) return;
    pistaCargadaRef.current = cancion.id;
    terminadaRef.current = false;
    fijarPista(cancion.empezoISO, cancion.duracionSeg);
    void sonarBiblioteca(cancion.audioUrl, cancion.id);
  }, [cancion, conectada, sonarBiblioteca, fijarPista]);

  useEffect(() => {
    return () => {
      operacionRef.current?.abort();
      transicionPendienteRef.current = false;
      if (transicionTimerRef.current) clearTimeout(transicionTimerRef.current);
      transicionTimerRef.current = null;
      desconectarAudioRef.current?.();
      desconectarAudioRef.current = null;
      if (audioRef.current) soltarElemento(audioRef.current);
      soltarReserva();
    };
  }, [soltarElemento, soltarReserva]);




  useEffect(() => {
    let crudo: string | null = null;
    try {
      crudo = localStorage.getItem("fugatti-toque-temprano");
      localStorage.removeItem("fugatti-toque-temprano");
    } catch {
      crudo = null;
    }
    const t = crudo === null ? NaN : Number(crudo);
    const edad = Date.now() - t;
    if (
      preview ||
      !Number.isFinite(t) ||
      edad < 0 ||
      edad > 15_000
    ) {
      return;
    }
    if (cargandoRef.current || sonandoRef.current || pausaDeseadaRef.current)
      return;


    desbloquearReproduccion(obtenerAudio());
    vivirRef.current();
  }, []);

  const [, setTic] = useState(0);
  useEffect(() => {
    if (!cancion?.empezoISO) return;
    const t = setInterval(() => {
      setTic((n) => n + 1);
      const audio = audioRef.current;
      if (
        !terminadaRef.current &&
        !pausaDeseadaRef.current &&
        !cortadaPorSilencioRef.current &&
        audio?.ended &&
        fuenteDe.get(audio) === cancionRef.current?.audioUrl
      ) {
        sonandoRef.current = false;
        setSonando(false);
        terminadaRef.current = true;
        vivirRef.current();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [cancion?.empezoISO]);

  const transcurridoSeg = cancion?.empezoISO
    ? Math.max(0, (Date.now() - new Date(cancion.empezoISO).getTime()) / 1000)
    : 0;

  const avisoMostrado =
    aviso ||
    (preview
      ? TEXTOS.vistaPrevia
      : !conectada
        ? ""
        : iniciando
          ? TEXTOS.sintonizando
        : !sonando && !silencio
          ? TEXTOS.esperaPrimerToque
          : "");

  return {
    cancion,
    sonando,
    transcurridoSeg,
    conectada,
    listo: conectada,
    iniciando,
    silencio,
    aviso: avisoMostrado,
    alternar,
  };
}
