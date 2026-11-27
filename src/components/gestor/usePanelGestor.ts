"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { borrarToken, cabeceraLlave } from "@/lib/llave-cliente";
import type {
  AlAire,
  AlbumPanel,
  ArtistaPanel,
  Cancion,
  CuentaPanel,
  EstadoSenal,
  HistorialOyentes,
  MetaBiblioteca,
  Quien,
} from "./tipos";

type AlbumesResp = {
  albumes: AlbumPanel[];
  artistas: ArtistaPanel[];
  sueltas: number;
};

export function useSesionGestor() {
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [quien, setQuien] = useState<Quien | null>(null);

  const reintentosSesion = useRef(0);
  const sondeoEnVuelo = useRef(false);
  const ultimoSondeo = useRef(0);

  const verificarSesion = useCallback(async () => {
    if (sondeoEnVuelo.current) return;

    const hacePoco = Date.now() - ultimoSondeo.current;
    if (hacePoco < 2000) return;
    ultimoSondeo.current = Date.now();
    sondeoEnVuelo.current = true;
    try {
      const res = await fetch("/api/biblioteca/sesion", {
        cache: "no-store",
        headers: cabeceraLlave(),
      });

      if (res.status === 429 || res.status >= 500) {
        const espera429 = Number(res.headers.get("retry-after") ?? 0);
        const espera =
          Number.isFinite(espera429) && espera429 > 0
            ? Math.min(espera429, 60) * 1000 + 500
            : 4000;
        if (reintentosSesion.current < 18) {
          reintentosSesion.current += 1;
          window.setTimeout(() => void verificarSesion(), espera);
          return;
        }
        reintentosSesion.current = 0;
        setConectado((actual) => (actual === null ? false : actual));
        return;
      }
      reintentosSesion.current = 0;
      const d = (await res.json().catch(() => null)) as {
        conectado?: boolean;
        quien?: Quien;
      } | null;
      if (d?.conectado) {
        setQuien(d.quien ?? null);
        setConectado(true);
      } else if (d && d.conectado === false) {
        borrarToken();
        setQuien(null);
        setConectado(false);
      } else {
        setConectado((actual) => (actual === null ? false : actual));
      }
    } catch {
      setConectado((actual) => (actual === null ? false : actual));
    } finally {
      sondeoEnVuelo.current = false;
    }
  }, []);

  useEffect(() => {
    void verificarSesion();
  }, [verificarSesion]);

  const cerrarSesion = useCallback(async () => {
    borrarToken();
    await fetch("/api/biblioteca/sesion", {
      method: "DELETE",
      cache: "no-store",
      keepalive: true,
    }).catch(() => {});
    setConectado(false);
    setQuien(null);
  }, []);

  return {
    conectado,
    setConectado,
    quien,
    setQuien,
    verificarSesion,
    cerrarSesion,
  };
}

export function useDatosGestor(
  conectado: boolean | null,
  quien: Quien | null,
  verificarSesion: () => Promise<void>,
) {
  const [canciones, setCanciones] = useState<Cancion[]>([]);
  const [albumes, setAlbumes] = useState<AlbumPanel[]>([]);
  const [artistas, setArtistas] = useState<ArtistaPanel[]>([]);
  const [sueltas, setSueltas] = useState(0);
  const [meta, setMeta] = useState<MetaBiblioteca | null>(null);
  const [cuentas, setCuentas] = useState<CuentaPanel[]>([]);
  const [alAire, setAlAire] = useState<AlAire | null>(null);
  const [oyentes, setOyentes] = useState<number | null>(null);
  const [historial, setHistorial] = useState<HistorialOyentes | null>(null);
  const [senalEstado, setSenalEstado] = useState<EstadoSenal | null>(null);

  const rolParaCarga = useRef<"dueno" | null>(null);
  if (conectado && quien?.rol === "dueno") rolParaCarga.current = "dueno";

  const cargarBibliotecaYAlbumes = useCallback(async () => {
    const [resBiblio, resAlbumes] = await Promise.all([
      fetch("/api/biblioteca", { cache: "no-store", headers: cabeceraLlave() }),
      fetch("/api/biblioteca/albumes", {
        cache: "no-store",
        headers: cabeceraLlave(),
      }),
    ]);
    if (resBiblio.status === 401 || resAlbumes.status === 401) {
      await verificarSesion();
      return;
    }
    if (resBiblio.ok) {
      const data = (await resBiblio.json()) as {
        canciones: Cancion[];
        meta: MetaBiblioteca;
      };
      setCanciones(data.canciones ?? []);
      setMeta(data.meta ?? null);
    }
    if (resAlbumes.ok) {
      const data = (await resAlbumes.json()) as AlbumesResp;
      setAlbumes(data.albumes ?? []);
      setArtistas(data.artistas ?? []);
      setSueltas(data.sueltas ?? 0);
    }
  }, [verificarSesion]);

  const cargarCuentas = useCallback(async () => {
    const res = await fetch("/api/biblioteca/cuentas", {
      cache: "no-store",
      headers: cabeceraLlave(),
    });
    if (res.status === 401 || res.status === 403) return;
    if (!res.ok) return;
    const data = (await res.json()) as { cuentas: CuentaPanel[] };
    setCuentas(data.cuentas ?? []);
  }, []);

  const cargarAire = useCallback(async () => {
    const [resAire, resOyentes, resHistorial, resSenal] = await Promise.all([
      fetch("/api/radio/now-playing", { cache: "no-store" }).catch(() => null),
      fetch("/api/radio/listeners", { cache: "no-store" }).catch(() => null),
      fetch("/api/radio/oyentes/historial", { cache: "no-store" }).catch(
        () => null,
      ),
      fetch("/api/radio/senal", { cache: "no-store" }).catch(() => null),
    ]);
    try {
      setAlAire(
        resAire && resAire.ok ? ((await resAire.json()) as AlAire) : null,
      );
    } catch {
      setAlAire(null);
    }
    try {
      setOyentes(
        resOyentes && resOyentes.ok
          ? (((await resOyentes.json()) as { espectadores?: number })
              .espectadores ?? null)
          : null,
      );
    } catch {
      setOyentes(null);
    }
    try {
      setHistorial(
        resHistorial && resHistorial.ok
          ? ((await resHistorial.json()) as HistorialOyentes)
          : null,
      );
    } catch {
      setHistorial(null);
    }
    try {
      setSenalEstado(
        resSenal && resSenal.ok
          ? ((await resSenal.json()) as EstadoSenal)
          : null,
      );
    } catch {
      setSenalEstado(null);
    }
  }, []);

  const cargarTodo = useCallback(async () => {
    await Promise.all([
      cargarBibliotecaYAlbumes(),
      cargarAire(),
      rolParaCarga.current === "dueno" ? cargarCuentas() : Promise.resolve(),
    ]);
  }, [cargarBibliotecaYAlbumes, cargarAire, cargarCuentas]);

  useEffect(() => {
    if (conectado) void cargarTodo();
  }, [conectado, cargarTodo]);

  useEffect(() => {
    if (!conectado) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void cargarAire();
    }, 30_000);
    return () => clearInterval(t);
  }, [conectado, cargarAire]);

  const vaciar = useCallback(() => {
    setCanciones([]);
    setAlbumes([]);
    setArtistas([]);
    setCuentas([]);
    setMeta(null);
  }, []);

  return {
    canciones,
    albumes,
    artistas,
    sueltas,
    meta,
    cuentas,
    alAire,
    oyentes,
    historial,
    senalEstado,
    cargarBibliotecaYAlbumes,
    cargarCuentas,
    cargarAire,
    vaciar,
  };
}

export function useCajonPanel() {
  const [esMovil, setEsMovil] = useState(false);
  useEffect(() => {
    const consulta = window.matchMedia("(max-width: 980px)");
    const alCambiar = (e: MediaQueryListEvent) => setEsMovil(e.matches);
    setEsMovil(consulta.matches);
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const botonMenuRef = useRef<HTMLButtonElement>(null);
  const cajonRef = useRef<HTMLElement>(null);

  const cajonAbiertoRef = useRef(false);
  cajonAbiertoRef.current = cajonAbierto;

  const cerrarCajon = useCallback(() => {
    setCajonAbierto(false);
    botonMenuRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!cajonAbierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrarCajon();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [cajonAbierto, cerrarCajon]);

  useEffect(() => {
    if (esMovil && cajonAbierto) cajonRef.current?.focus();
  }, [esMovil, cajonAbierto]);

  useEffect(() => {
    if (!esMovil) return;
    if (cajonAbierto) document.body.classList.add("panel-cajon-abierto");
    else document.body.classList.remove("panel-cajon-abierto");
    return () => document.body.classList.remove("panel-cajon-abierto");
  }, [esMovil, cajonAbierto]);

  useEffect(() => {
    const alNavegar = () => {
      if (cajonAbiertoRef.current) setCajonAbierto(false);
    };
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);

  useEffect(() => {
    if (!esMovil && cajonAbierto) setCajonAbierto(false);
  }, [esMovil, cajonAbierto]);

  return {
    esMovil,
    cajonAbierto,
    setCajonAbierto,
    botonMenuRef,
    cajonRef,
    cerrarCajon,
  };
}

export function useLateralPanel() {
  const [lateralAbierto, setLateralAbierto] = useState(true);

  useEffect(() => {
    try {
      const guardado = localStorage.getItem("fugatti-panel-lateral");
      if (guardado === "cerrado") setLateralAbierto(false);
    } catch {}
    const alCambiar = (e: Event) => {
      setLateralAbierto((e as CustomEvent<string>).detail !== "cerrado");
    };
    window.addEventListener("fugatti-lateral", alCambiar);
    try {
      if (localStorage.getItem("fugatti-panel-denso") === "1") {
        document.documentElement.classList.add("panel-denso");
      }

      if (localStorage.getItem("fugatti-panel-tema") === "claro") {
        document.documentElement.classList.add("panel-claro");
      }
    } catch {}
    return () => window.removeEventListener("fugatti-lateral", alCambiar);
  }, []);

  const alternarLateral = () => {
    setLateralAbierto((abierto) => {
      try {
        localStorage.setItem(
          "fugatti-panel-lateral",
          abierto ? "cerrado" : "abierto",
        );
      } catch {}
      return !abierto;
    });
  };

  const abrirLateral = () => {
    if (lateralAbierto) return;
    setLateralAbierto(true);
    try {
      localStorage.setItem("fugatti-panel-lateral", "abierto");
    } catch {}
    window.dispatchEvent(
      new CustomEvent("fugatti-lateral", { detail: "abierto" }),
    );
  };

  return { lateralAbierto, alternarLateral, abrirLateral };
}
