"use client";

import {
  CalendarX,
  EyeOff,
  Info,
  MessageSquareText,
  Music2,
  Ticket,
} from "lucide-react";
import type { BotonRadioId, FestivalDatos, ModoEvento } from "@/lib/festival";
import type { Red } from "@/lib/redes-compartir";

export type PinTemporalResp = {
  activo: boolean;
  expiraISO?: string;
  creadoISO?: string;
  creadoPor?: string;
  codigo?: string | null;
};

export type ConfigResp = {
  version?: string;
  rol?: string;
  pinTemporal?: PinTemporalResp;
  pinPersonalizado?: boolean;

  pinDesactivado?: boolean;
  pinLecturaActiva?: boolean;
  pinLecturaFijadaPorEntorno?: boolean;
  espectadorHoras?: number;
  cuentasDuenoActivas?: number;

  acercaBloqueado?: boolean;
};

export type AjustesCopiasPanel = {
  activada: boolean;
  frecuencia: "6h" | "12h" | "diaria" | "semanal" | "nunca";
  hora: string;
  conservar: number;
};

export type EstadoCopiasPanel = {
  ajustes: AjustesCopiasPanel;
  ultimaCorrectaISO: string | null;
  ultimoFallo: { motivo: string; reintentoISO: string } | null;
  copias: { nombre: string; bytes: number; fechaISO: string }[];
};

export type SpotifyPanel = {
  configurado: boolean;
  clientId?: string;
  secretoEnmascarado?: string;
  legible?: boolean;
  creadoISO?: string;
  creadoPor?: string;
  usandoEntorno: boolean;
};

export type EventoPanel = {
  fechaISO: string;
  actor: string;
  accion: string;
  detalle?: string;
};

export type InfoCanciones = {
  canciones: number;
  tamanoBytes: number;
  partes: number;
  tamanoParteMB: number;
  subidaMaxMB?: number;
  detrasDeProxy?: boolean;
};

export function copiasNombreBonito(nombre: string): string {
  const m = nombre.match(
    /^copia-automatica-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.zip$/,
  );
  if (!m) return nombre;
  const [, , mes, dia, hora, min] = m;
  const meses = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  return `${Number(dia)} ${meses[Number(mes) - 1]} ${hora}:${min}`;
}

export function cuentaAtras(iso?: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "expirado";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 día" : `${d} días`;
}

export const DURACIONES: { etiqueta: string; horas: number }[] = [
  { etiqueta: "1 hora", horas: 1 },
  { etiqueta: "6 horas", horas: 6 },
  { etiqueta: "12 horas", horas: 12 },
  { etiqueta: "24 horas", horas: 24 },
  { etiqueta: "3 días", horas: 72 },
  { etiqueta: "7 días", horas: 168 },
];

export function filaValida(red: Red): boolean {
  return !!red.nombre.trim() && /^https?:\/\/.+/i.test(red.url.trim());
}

export function aplicarTemaPanel(tema: "oscuro" | "claro") {
  document.documentElement.classList.toggle("panel-claro", tema === "claro");
}

export const MODOS_EVENTO: {
  valor: ModoEvento;
  titulo: string;
  descripcion: string;
  icono: React.ComponentType<{ className?: string }>;
  claseIcono: string;
}[] = [
  {
    valor: "evento",
    titulo: "Con evento",
    descripcion: "Boletos y redes a la vista en la radio.",
    icono: Ticket,
    claseIcono: "panel-icono-sem-evento",
  },
  {
    valor: "sin-evento",
    titulo: "Sin evento",
    descripcion: "En lugar de boletos, el mensaje de próxima edición.",
    icono: CalendarX,
    claseIcono: "panel-icono-sem-sin-evento",
  },
  {
    valor: "oculto",
    titulo: "Ocultar la sección",
    descripcion: "Ni enlace ni mensaje: la zona de boletos desaparece.",
    icono: EyeOff,
    claseIcono: "panel-icono-sem-ocultar",
  },
];

export const ICONOS_BOTON: Record<
  BotonRadioId,
  { icono: React.ComponentType<{ className?: string }>; clase: string }
> = {
  letra: { icono: MessageSquareText, clase: "panel-icono-sem-letra" },
  cartel: { icono: Music2, clase: "panel-icono-sem-cartel" },
  sobre: { icono: Info, clase: "panel-icono-sem-sobre" },
};

export const ZONAS_HORARIAS: string[] = (() => {
  try {
    const zonas = (
      Intl as unknown as { supportedValuesOf(k: string): string[] }
    ).supportedValuesOf("timeZone");
    return zonas?.length ? zonas : ["America/Mazatlan"];
  } catch {
    return ["America/Mazatlan"];
  }
})();

export const CLAVE_LATERAL = "fugatti-panel-lateral";
export const CLAVE_DENSO = "fugatti-panel-denso";
export const CLAVE_TEMA = "fugatti-panel-tema";

export const FESTIVAL_BASE: FestivalDatos = {
  nombre: "",
  titulo: "",
  subtitulo: "",
  edicion: "",
  fase: "",
  fechas: "",
  fechaISO: "",
  lugar: "",
  direccion: "",
  ciudad: "",
  urlBoletos: "",
  etiquetaBoletos: "",
  zonaHoraria: "",
  logoUrl: "",
  cartelUrl: "",
  sobreParrafos: ["", ""],
  sobreBoletos: "",
  textoBoletos: "",
  mensajeCompartir: "",
  mensajeSinEvento: "",
  colorAcento: "",
  sitioUrl: "",
  urlCartel: "",
  cartelLista: [],

  modoEvento: "evento",
  botonesOcultos: [],
};
