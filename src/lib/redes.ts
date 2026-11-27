import { adivinarIcono, iconoValido, type Red } from "./redes-compartir";
import { leerAjuste, escribirAjuste, tocarCentinela } from "./db";











const CLAVE = "redes";

const MAX_REDES = 8;

function texto(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function sanear(entrada: unknown): Red | null {
  if (!entrada || typeof entrada !== "object") return null;
  const crudo = entrada as Record<string, unknown>;
  const nombre = texto(crudo.nombre).slice(0, 40);
  const url = texto(crudo.url).slice(0, 300);
  if (!nombre || !url) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  const icono = iconoValido(crudo.icono) || adivinarIcono(url);
  return { nombre, url, icono };
}

export function leerRedes(): Red[] {
  const datos = leerAjuste<{ redes?: unknown }>(CLAVE) ?? {};
  const lista = Array.isArray(datos.redes) ? datos.redes : [];
  return lista
    .map(sanear)
    .filter((r): r is Red => r !== null)
    .slice(0, MAX_REDES);
}

export function escribirRedes(entrada: unknown): Red[] {
  tocarCentinela("redes");
  const lista = Array.isArray(entrada) ? entrada : [];
  const redes = lista
    .map(sanear)
    .filter((r): r is Red => r !== null)
    .slice(0, MAX_REDES);
  escribirAjuste(CLAVE, { redes });
  return redes;
}
