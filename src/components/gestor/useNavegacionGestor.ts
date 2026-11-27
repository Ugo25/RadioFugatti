"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SUBCONFIGS, type Seccion, type Subconfig } from "./tipos";
import type { Permiso } from "@/lib/permisos";
import type { FiltroAlbum } from "./Biblioteca";

export function useNavegacionGestor({
  esDueno,
  esEspectador,
  misPermisos,
  sucioRef,
  esMovil,
  cerrarCajon,
}: {
  esDueno: boolean;
  esEspectador: boolean;
  misPermisos: Set<Permiso>;
  sucioRef: React.RefObject<boolean>;
  esMovil: boolean;
  cerrarCajon: () => void;
}) {
  const [seccion, setSeccion] = useState<Seccion>("resumen");

  const [pinInicialPorUrl] = useState(() => {
    if (typeof window === "undefined") return false;
    const url = new URL(window.location.href);
    const marca = url.searchParams.get("pantalla") === "pin-inicial";
    if (marca) {
      url.searchParams.delete("pantalla");
      window.history.replaceState({}, "", url.pathname + (url.search || ""));
    }
    return marca;
  });

  const [pinInicialPorSesion] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem("fugatti-pantalla-pin") === "1";
    } catch {
      return false;
    }
  });

  const [pinYaCambiado, setPinYaCambiado] = useState(false);

  const [subConfig, setSubConfig] = useState<Subconfig>("acceso");
  const [subMenuAbierto, setSubMenuAbierto] = useState(false);

  const [descarte, setDescarte] = useState(0);

  const [albumFiltro, setAlbumFiltro] = useState<FiltroAlbum>("todos");
  const [artistaFiltro, setArtistaFiltro] = useState<string | null>(null);

  const subConfigRef = useRef<Subconfig>("acceso");
  subConfigRef.current = subConfig;
  const seccionRef = useRef<Seccion>("resumen");
  seccionRef.current = seccion;

  const previaSeccionRef = useRef<Seccion>("resumen");

  const permisosTiene = (p: Permiso) => esDueno || misPermisos.has(p);

  const subconfigsVisibles = SUBCONFIGS.filter(
    (c) =>
      esDueno || (!c.soloDueno && (!c.permiso || permisosTiene(c.permiso))),
  );

  const subSegura = useCallback(
    (pedida: string | null): Subconfig =>
      subconfigsVisibles.some((c) => c.id === pedida)
        ? (pedida as Subconfig)
        : "acceso",
    [subconfigsVisibles],
  );

  const salirConPermiso = (): boolean =>
    !sucioRef.current ||
    window.confirm(
      "Hay cambios sin guardar en esta sección. ¿Salir de todos modos?",
    );

  const descartarCambios = (): boolean => {
    if (!sucioRef.current) return false;
    setDescarte((n) => n + 1);
    return true;
  };

  const irASubconfig = (nueva: Subconfig) => {
    if (nueva === subConfig && seccion === "configuracion") {
      setSubMenuAbierto(false);
      if (esMovil) cerrarCajon();
      return;
    }
    if (!salirConPermiso()) return;
    descartarCambios();
    sucioRef.current = false;
    if (esMovil) cerrarCajon();
    if (seccion !== "configuracion") previaSeccionRef.current = seccion;
    setSubConfig(nueva);

    const destino = `/gestor?cfg=${nueva}`;
    if (window.location.pathname + window.location.search !== destino) {
      window.history.pushState(null, "", destino);
    }
  };

  const irA = (nueva: Seccion, albumId?: string | null) => {
    if (seccion === nueva && albumId === undefined) return;
    if (!salirConPermiso()) return;
    descartarCambios();
    sucioRef.current = false;
    if (esMovil) cerrarCajon();
    if (albumId !== undefined) setAlbumFiltro(albumId ?? "sueltas");
    if (nueva === "configuracion" && seccion !== "configuracion") {
      previaSeccionRef.current = seccion;
    }
    setSeccion(nueva);

    setSubMenuAbierto(nueva === "configuracion" && seccion !== "configuracion");

    window.history.pushState(
      null,
      "",
      nueva === "configuracion" ? "/gestor?cfg=acceso" : "/gestor",
    );
  };

  const irAArtista = (artista: string) => {
    setArtistaFiltro(artista);
    setAlbumFiltro("todos");
    setSeccion("biblioteca");
  };

  const seccionVisible: Seccion =
    (seccion === "cuentas" || seccion === "configuracion") &&
    (esEspectador || (!esDueno && seccion === "cuentas"))
      ? "resumen"
      : seccion;

  useEffect(() => {
    const leerURL = () => {
      const cfg = new URLSearchParams(window.location.search).get("cfg");
      if (cfg) {
        setSubConfig(subSegura(cfg));
        setSeccion("configuracion");
        return;
      }

      if (seccionRef.current === "configuracion") {
        setSeccion(previaSeccionRef.current);
      }
    };
    const alVolver = () => {
      if (
        sucioRef.current &&
        !window.confirm(
          "Hay cambios sin guardar en esta sección. ¿Salir de todos modos?",
        )
      ) {
        window.history.pushState(
          null,
          "",
          `/gestor?cfg=${subConfigRef.current}`,
        );
        return;
      }
      sucioRef.current = false;

      descartarCambios();
      leerURL();
    };
    leerURL();
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [subSegura]);

  const pantallaPinActiva = useCallback(
    (quienExige: boolean | undefined): boolean =>
      !pinYaCambiado &&
      (pinInicialPorUrl || pinInicialPorSesion || !!quienExige),
    [pinYaCambiado, pinInicialPorUrl, pinInicialPorSesion],
  );

  return {
    seccion,
    seccionVisible,
    subConfig,
    subSegura,
    subMenuAbierto,
    setSubMenuAbierto,
    descarte,
    albumFiltro,
    setAlbumFiltro,
    artistaFiltro,
    setArtistaFiltro,
    pantallaPinActiva,
    setPinYaCambiado,
    irA,
    irASubconfig,
    irAArtista,
    subconfigsVisibles,
    previaSeccionRef,
  };
}
