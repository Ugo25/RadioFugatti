"use client";

import { useEffect, useState } from "react";
import { pedirGestor } from "./api";
import { SubAcceso } from "./config/SubAcceso";
import { SubApariencia } from "./config/SubApariencia";
import { SubAcerca } from "./config/SubAcerca";
import { SubBitacora } from "./config/SubBitacora";
import { SubDatos } from "./config/SubDatos";
import { SubEvento } from "./config/SubEvento";
import { SubIntegraciones } from "./config/SubIntegraciones";
import { SubRedes } from "./config/SubRedes";
import {
  type EventoPanel,
  CLAVE_LATERAL,
  CLAVE_DENSO,
  CLAVE_TEMA,
} from "./config/comun";
import { useConfiguracionBase, usePinTemporal } from "./config/useAcceso";
import { useMiCuenta, useAccionAcceso } from "./config/useMiCuenta";
import {
  useCopiasPanel,
  useRespaldoDatos,
  useRespaldoCanciones,
} from "./config/useDatos";
import { useRedesPanel } from "./config/useRedes";
import { useSpotifyPanel } from "./config/useSpotify";
import {
  useFestivalPanel,
  isoAInput,
  inputAIso,
} from "./config/useFestival";

import type { Subconfig } from "./tipos";
import { type MetaBiblioteca, type Quien } from "./tipos";

export function Configuracion({
  quien,
  meta,
  totalCanciones,
  duracionTotalSeg,
  onSalir,
  sub,
  onSucio,
  logoPanel,
  descarte = 0,
}: {
  quien: Quien | null;
  meta: MetaBiblioteca | null;
  totalCanciones: number;
  duracionTotalSeg: number;
  onSalir: () => void;

  sub: Subconfig;

  onSucio: (sucio: boolean) => void;

  logoPanel?: string;

  descarte?: number;
}) {
  const esDueno = quien?.rol === "dueno";

  const { config, setConfig } = useConfiguracionBase();
  const pin = usePinTemporal(config, setConfig, sub);
  const miCuenta = useMiCuenta(quien, sub);
  const acceso = useAccionAcceso(setConfig, sub);
  const festival = useFestivalPanel(esDueno, sub, descarte);
  const redes = useRedesPanel(esDueno, sub, descarte);
  const spotify = useSpotifyPanel(esDueno, sub);
  const copias = useCopiasPanel(esDueno, sub);
  const respaldoDatos = useRespaldoDatos(sub);
  const respaldoCanciones = useRespaldoCanciones(sub);

  const [lateral, setLateral] = useState<"abierto" | "cerrado">("abierto");
  const [denso, setDenso] = useState(false);
  const [tema, setTema] = useState<"oscuro" | "claro">("oscuro");
  useEffect(() => {
    try {
      const guardado = localStorage.getItem(CLAVE_LATERAL);
      if (guardado === "cerrado" || guardado === "abierto")
        setLateral(guardado);
      setDenso(localStorage.getItem(CLAVE_DENSO) === "1");
      if (localStorage.getItem(CLAVE_TEMA) === "claro") setTema("claro");
    } catch {}
  }, []);

  const [auditoria, setAuditoria] = useState<{
    eventos: EventoPanel[];
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!esDueno || sub !== "bitacora") return;
    setAuditoria(null);
    pedirGestor("/api/biblioteca/auditoria?pagina=1&porPagina=20").then(
      async (res) => {
        if (!res?.ok) return;
        const data = (await res.json().catch(() => null)) as {
          eventos?: EventoPanel[];
          total?: number;
        } | null;
        if (data) {
          setAuditoria({ eventos: data.eventos ?? [], total: data.total ?? 0 });
        }
      },
    );
  }, [esDueno, sub]);

  useEffect(() => {
    onSucio(festival.festivalSucio || redes.redesSucio);
  }, [festival.festivalSucio, redes.redesSucio, onSucio]);
  useEffect(() => {
    if (!festival.festivalSucio && !redes.redesSucio) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [festival.festivalSucio, redes.redesSucio]);

  return (
    <div className="panel-config">
      {sub === "acceso" ? (
        <SubAcceso
          quien={quien}
          esDueno={esDueno}
          config={config}
          onSalir={onSalir}
          {...miCuenta}
          {...pin}
          {...acceso}
        />
      ) : null}

      {sub === "bitacora" && esDueno ? (
        <SubBitacora auditoria={auditoria} />
      ) : null}

      {sub === "apariencia" ? (
        <SubApariencia
          logoPanel={logoPanel}
          lateral={lateral}
          setLateral={setLateral}
          denso={denso}
          setDenso={setDenso}
          tema={tema}
          setTema={setTema}
          {...festival}
        />
      ) : null}

      {sub === "datos" ? (
        <SubDatos
          esDueno={esDueno}
          totalCanciones={totalCanciones}
          duracionTotalSeg={duracionTotalSeg}
          meta={meta}
          {...copias}
          {...respaldoDatos}
          {...respaldoCanciones}
        />
      ) : null}

      {sub === "redes" ? (
        <SubRedes
          esDueno={esDueno}
          datosFestival={festival.datosFestival}
          {...redes}
        />
      ) : null}

      {sub === "integraciones" && esDueno ? (
        <SubIntegraciones {...spotify} />
      ) : null}

      {sub === "evento" && esDueno ? (
        <SubEvento
          config={config}
          isoAInput={isoAInput}
          inputAIso={inputAIso}
          {...festival}
        />
      ) : null}

      {sub === "acerca" ? (
        <SubAcerca datosFestival={festival.datosFestival} config={config} />
      ) : null}
    </div>
  );
}
