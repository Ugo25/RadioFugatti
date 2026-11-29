"use client";

export const RADIO_CONFIG: {
  apiBase: string;
  oyentesCadaMs: number;
  sinDatosMs: number;
  maximoMs: number;
  letraFueraMs: number;
  topeSenalMs: number;
  topeCambiosMs: number;
  topeSinDatosMs: number;
  topeSituarMs: number;
  topeDescargaMs: number;
} = {
  apiBase: "/api/radio",

  oyentesCadaMs: 20_000,
  sinDatosMs: 30_000,
  maximoMs: 5 * 60_000,
  letraFueraMs: 6_000,
  // Ninguna espera del reproductor se queda sin fin. Una petición a la señal
  // que no contesta en 8 s se da por colgada (al arrancar se repite una vez).
  topeSenalMs: 8_000,
  // El endpoint de cambios mantiene abierta la petición hasta 20 s.
  topeCambiosMs: 25_000,
  // Lo mismo el audio: si deja de llegar nada nuevo durante este tiempo, la
  // conexión se colgó y no hay por qué seguir esperando.
  topeSinDatosMs: 8_000,
  // Tiempo máximo para dejar el audio en el punto en vivo, aunque sigan
  // llegando datos (una conexión muy lenta).
  topeSituarMs: 25_000,
  // Tiempo máximo para traerse una canción entera a la memoria.
  topeDescargaMs: 4 * 60_000,
};

export type SiguienteCancion = {
  id: string;
  titulo: string;
  artista: string;
  album?: string;
  portada?: string;
  duracionSeg?: number;
  audioUrl: string;
};

export type Cancion = {
  id: string;
  titulo: string;
  artista: string;
  album?: string;
  portada?: string;
  duracionSeg?: number;
  empezoISO?: string;
  audioUrl?: string;
  letra?: string[];
  origen?: "biblioteca";
  siguienteId?: string;
  siguienteUrl?: string;
  siguiente?: SiguienteCancion;
};

export const TEXTOS = {
  sinCancionTitulo: "",
  sinCancionArtista: "Encendiendo la señal…",
  senalNoDisponible:
    "Señal no disponible en este momento; vuelve en cuanto se restablezca.",
  graciasTitulo: "Gracias por escuchar",
  silencioNocturno: "Silencio nocturno programado",
  silencioNocturnoAviso: "La radio vuelve en cuanto termine el descanso.",
  letraEsperando:
    "Aquí verás la letra de la canción sonando: se enciende junto con la señal.",
  letraCargando: "Cargando la letra…",
  letraNoDisponible: "Letra no disponible para esta canción.",
  letraInstrumental: "Instrumental — esta canción no tiene letra, solo música.",

  esperaPrimerToque: "Toca ▶ y la radio suena al minuto en vivo.",
  conectando: "Conectando con la señal…",
  sintonizando: "Sintonizando el punto en vivo…",
  vistaPrevia:
    "Vista previa del panel: la señal no suena aquí ni se cuenta tu visita.",
  senalFuera: "La señal no está al aire en este momento.",
  falloRed: "No se pudo conectar con la señal: revisa tu conexión.",
  falloReproductor:
    "El reproductor no pudo cargar. Revisa tu conexión o intenta de nuevo.",
  tarda: "La conexión está tardando. Toca ▶ para volver a intentarlo.",
  descargando: "Descargando la canción…",
} as const;

export type Silencio = {
  motivo: "emergencia" | "nocturno";
  reanudacionISO?: string;
  titulo?: string;
  detalle?: string;
  mensaje?: string;
};

// "sinRespuesta": la petición no contestó a tiempo (motivo "tarda": la red se
// colgó) o falló (motivo "red": sin cobertura, servidor inalcansable). No es lo
// mismo que "apagada" (el servidor contestó que no hay nada al aire): aquí no
// se sabe, así que no se cambia lo que hubiera en pantalla.
export type EstadoSenal =
  | { tipo: "cancion"; cancion: Cancion }
  | ({ tipo: "silencio" } & Silencio)
  | { tipo: "apagada" }
  | { tipo: "sinRespuesta"; motivo: "tarda" | "red" };

export function formatearTiempo(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = Math.floor(seg % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatearRestante(seg: number): string {
  return `−${formatearTiempo(Math.max(0, seg))}`;
}

export const apiConectada = () => RADIO_CONFIG.apiBase !== "";

