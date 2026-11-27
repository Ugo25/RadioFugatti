import path from "node:path";
import {
  DIR_BIBLIOTECA,
  type CancionBiblioteca,
} from "./biblioteca";
import { type IndiceLetras } from "./letras";
import { type Album } from "./albumes";
import { type EstadoRadio } from "./estado-radio";
import { type PuntoOyentes } from "./oyentes";
import type { Red } from "./redes-compartir";
import { type EventoAuditoria } from "./auditoria";
export const FORMATO_RESPALDO = 3;
export const TAMANO_IMAGEN_MAX = 8 * 1024 * 1024;

export const DIR_PORTADAS = path.join(DIR_BIBLIOTECA, "portadas");
export const DIR_CARATULAS = path.join(DIR_BIBLIOTECA, "caratulas-albumes");

export type InformeRespaldo = {
  cancionesRestauradas: number;
  cancionesSinAudio: number;
  metadatosAplicados: number;
  letrasVinculadas: number;
  letrasYaEstaban: number;
  letrasPendientes: number;
  albumesRestaurados: number;
  cuentasRecuperadas: number;
  silencioNocturnoRestaurado: boolean;
  historialFusionado: boolean;
  festivalRestaurado: boolean;
  imagenesEscritas: number;
  audioIgnorado: number;
  aviso: string;
};

export type EntradasRespaldo = {
  biblio: CancionBiblioteca[];
  letras: IndiceLetras | null;
  albumes: Album[] | null;
  cuentas: unknown[] | null;
  estado: EstadoRadio | null;
  oyentes: PuntoOyentes[] | null;
  redes: Red[] | null;
  festival: Record<string, unknown> | null;
  archivos: Map<string, Buffer>;

  audioIgnorado: number;

  baseRadio: Buffer | null;

  bitacora: EventoAuditoria[] | null;
};

