"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { RADIO_CONFIG, TEXTOS, apiConectada, type Cancion, type Silencio } from "./radio-config";
import { pedirSenal } from "./radio-senal";
import { invalidarLetras } from "./radio-letras";

export function useRadio(preview = false) {
  const conectada = apiConectada();
  const [cancion, setCancion] = useState<Cancion | null>(null);
  const [sonando, setSonando] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [silencio, setSilencio] = useState<Silencio | null>(null);

  const sonandoRef = useRef(false);
  const pausaDeseadaRef = useRef(false);
  const pistaCargadaRef = useRef("");
  const viviendoRef = useRef(false);
  const vivirRef = useRef<() => void>(() => {});

  const despertarRef = useRef<() => void>(() => {});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cortadaPorSilencioRef = useRef(false);

  const empezoMsRef = useRef<number | null>(null);
  const duracionRef = useRef(0);
  const saltoInternoRef = useRef(0);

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

  const conectarEventos = useCallback(
    (el: HTMLAudioElement) => {
      el.addEventListener("play", () => {
        if (audioRef.current !== el) return;
        pausaDeseadaRef.current = false;
        cortadaPorSilencioRef.current = false;
        if (!sonandoRef.current) {
          sonandoRef.current = true;
          setSonando(true);
        }
        setAviso("");
      });
      el.addEventListener("pause", () => {
        if (audioRef.current !== el) return;
        if (sonandoRef.current) {
          sonandoRef.current = false;
          setSonando(false);
        }
      });
      el.addEventListener("ended", () => {
        if (audioRef.current !== el) return;
        sonandoRef.current = false;
        setSonando(false);
        vivirRef.current();
      });

      el.addEventListener("seeking", () => {
        if (audioRef.current !== el) return;
        if (Date.now() - saltoInternoRef.current < 500) return;
        const vivo = posicionViva();
        if (vivo === null) return;
        if (Math.abs(el.currentTime - vivo) > 2.5) moverA(el, vivo);
      });
    },
    [moverA, posicionViva],
  );

  const obtenerAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      conectarEventos(el);
      audioRef.current = el;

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
    }
    return audioRef.current;
  }, [conectarEventos]);

  const precargaRef = useRef<{ id: string; el: HTMLAudioElement } | null>(null);

  const soltarElemento = useCallback((el: HTMLAudioElement) => {
    try {
      el.pause();
      el.removeAttribute("src");
      el.load();
    } catch {}
  }, []);

  const precargar = useCallback(
    (id: string, url: string) => {
      if (!id || !url) return;
      if (precargaRef.current?.id === id) return;
      if (id === pistaCargadaRef.current) return;
      const previa = precargaRef.current;
      if (previa) soltarElemento(previa.el);
      const el = new Audio();
      el.preload = "auto";
      conectarEventos(el);
      el.src = url;
      precargaRef.current = { id, el };
    },
    [conectarEventos, soltarElemento],
  );

  const cortarPorSilencio = useCallback((estado: Silencio) => {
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
      if (!el.paused) el.pause();
    }
  }, []);

  const sonarBiblioteca = useCallback(
    async (url: string, segundo: number, id = "") => {
      const el = obtenerAudio();
      const precargada = precargaRef.current;

      if (
        id &&
        precargada &&
        precargada.id === id &&
        precargada.el.src &&
        precargada.el.src.includes(url) &&
        precargada.el.readyState >= 1
      ) {
        precargaRef.current = null;
        const viejo = el;
        audioRef.current = precargada.el;
        if (viejo !== precargada.el) {
          viejo.pause();
          soltarElemento(viejo);
        }
        moverA(precargada.el, segundo);
        try {
          await precargada.el.play();
        } catch {
          setAviso(TEXTOS.falloReproductor);
        }
        return;
      }

      if (precargada && precargada.id !== id) {
        soltarElemento(precargada.el);
        precargaRef.current = null;
      }
      if (!el.src || !el.src.includes(url)) {
        el.src = url;
        if (el.readyState < 1) {
          await Promise.race([
            new Promise<void>((r) =>
              el.addEventListener("loadedmetadata", () => r(), { once: true }),
            ),
            new Promise<void>((r) => setTimeout(r, 2500)),
          ]);
        }
      }
      moverA(el, segundo);
      try {
        await el.play();
      } catch {
        setAviso(TEXTOS.falloReproductor);
      }
    },
    [obtenerAudio, moverA, soltarElemento],
  );

  const vivir = useCallback(async () => {
    if (viviendoRef.current) return;
    viviendoRef.current = true;
    setIniciando(true);
    try {
      const resultado = await pedirSenal();
      if (resultado.tipo === "silencio") {
        cortarPorSilencio(resultado);
        return;
      }
      const alAire = resultado.tipo === "cancion" ? resultado.cancion : null;
      if (!alAire?.audioUrl) {
        setSilencio(null);
        setAviso(TEXTOS.senalFuera);
        return;
      }
      setSilencio(null);
      const objetivoMs = alAire.empezoISO
        ? Date.now() - new Date(alAire.empezoISO).getTime()
        : 0;
      const duracion = alAire.duracionSeg ?? 0;
      const segundoVivo = Math.max(
        0,
        Math.min(
          objetivoMs / 1000,
          duracion > 0 ? duracion - 3 : Number.MAX_SAFE_INTEGER,
        ),
      );

      pistaCargadaRef.current = alAire.id;
      pausaDeseadaRef.current = false;
      fijarPista(alAire.empezoISO, alAire.duracionSeg);

      setCancion(alAire);
      if (alAire.siguienteId && alAire.siguienteUrl) {
        precargar(alAire.siguienteId, alAire.siguienteUrl);
      }
      await sonarBiblioteca(alAire.audioUrl, segundoVivo, alAire.id);
    } catch {
      setAviso(TEXTOS.falloRed);
    } finally {
      viviendoRef.current = false;
      setIniciando(false);
    }
  }, [sonarBiblioteca, cortarPorSilencio, fijarPista, precargar]);

  vivirRef.current = () => void vivir();

  const alternar = useCallback(() => {
    if (preview) return;
    if (!audioRef.current) {
      void vivir();
      return;
    }
    if (sonandoRef.current) {
      pausaDeseadaRef.current = true;
      audioRef.current.pause();
    } else {
      void vivir();
    }
  }, [vivir, preview]);

  useEffect(() => {
    if (!conectada) return;
    let vivo = true;
    let timer: ReturnType<typeof setTimeout>;

    const programar = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(consultar, ms);
    };

    const consultar = async () => {
      const resultado = await pedirSenal();
      if (!vivo) return;
      if (resultado.tipo === "silencio") {
        cortarPorSilencio(resultado);

        programar(15_000);
        return;
      }
      setSilencio(null);
      if (resultado.tipo === "cancion") {
        const nueva = resultado.cancion;
        setCancion(nueva);

        if (!sonandoRef.current) setAviso("");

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
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        consultar();
      }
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
    let sellosPrevios: Record<string, number> = {};
    const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

    const paso = async () => {
      while (vivo) {
        try {
          const res = await fetch(
            `/api/radio/cambios${desde ? `?desde=${desde}` : ""}`,
            { cache: "no-store" },
          );
          if (!vivo) return;
          if (!res.ok) {
            await dormir(5_000);
            continue;
          }
          const datos = (await res.json()) as {
            version?: number;
            cambios?: Record<string, number>;
          };
          if (!vivo) return;
          const sellos = datos.cambios ?? {};
          let refrescarSenal = false;
          for (const [clave, sello] of Object.entries(sellos)) {
            if (!desde || sellosPrevios[clave] === undefined) continue;
            if (sello === sellosPrevios[clave]) continue;
            if (clave === "letras") invalidarLetras();
            else refrescarSenal = true;
          }
          sellosPrevios = sellos;
          desde = datos.version ?? 0;
          if (refrescarSenal) despertarRef.current();
        } catch {
          if (!vivo) return;
          await dormir(5_000);
        }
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

          if (senal.id !== pistaCargadaRef.current) {
            pistaCargadaRef.current = senal.id;
            fijarPista(senal.empezoISO, senal.duracionSeg);
            const duracion = senal.duracionSeg ?? 0;
            const objetivoMs = Date.now() - new Date(senal.empezoISO).getTime();
            const segundo = Math.max(
              0,
              Math.min(
                objetivoMs / 1000,
                duracion > 0 ? duracion - 3 : Number.MAX_SAFE_INTEGER,
              ),
            );
            await sonarBiblioteca(senal.audioUrl, segundo, senal.id);
            return;
          }

          if (senal.siguienteId && senal.siguienteUrl) {
            precargar(senal.siguienteId, senal.siguienteUrl);
          }
          fijarPista(senal.empezoISO, senal.duracionSeg);
          const objetivoMs = Date.now() - new Date(senal.empezoISO).getTime();

          if (Math.abs(el.currentTime * 1000 - objetivoMs) > 8_000) {
            moverA(el, Math.max(0, objetivoMs / 1000));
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
    moverA,
    precargar,
  ]);

  useEffect(() => {
    if (!conectada || !cancion?.id) return;
    if (!sonandoRef.current || pausaDeseadaRef.current) return;
    if (cancion.id === pistaCargadaRef.current) return;
    if (!cancion.audioUrl) return;
    pistaCargadaRef.current = cancion.id;
    fijarPista(cancion.empezoISO, cancion.duracionSeg);
    (async () => {
      try {
        const objetivoMs = cancion.empezoISO
          ? Date.now() - new Date(cancion.empezoISO).getTime()
          : 0;
        const duracion = cancion.duracionSeg ?? 0;
        const segundo = Math.max(
          0,
          Math.min(
            objetivoMs / 1000,
            duracion > 0 ? duracion - 3 : Number.MAX_SAFE_INTEGER,
          ),
        );
        await sonarBiblioteca(cancion.audioUrl as string, segundo, cancion.id);
      } catch {
        pistaCargadaRef.current = "";
      }
    })();
  }, [cancion, conectada, sonarBiblioteca, fijarPista]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (precargaRef.current) {
        precargaRef.current.el.pause();
      }
    };
  }, []);

  const [, setTic] = useState(0);
  useEffect(() => {
    if (!cancion?.empezoISO) return;
    const t = setInterval(() => setTic((n) => n + 1), 1000);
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

