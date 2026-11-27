import fs from "node:fs";
import path from "node:path";
import { strToU8, zipSync } from "fflate";
import { DIR_BIBLIOTECA, nombreSeguro, leerBiblioteca } from "./biblioteca";
import { leerIndiceLetras } from "./letras";
import { leerAlbumes } from "./albumes";
import { leerCuentasRespaldo, DIR_FOTOS_CUENTAS } from "./cuentas";
import { leerEstadoRadio } from "./estado-radio";
import { puntosOyentes } from "./oyentes";
import { leerRedes } from "./redes";
import { DIR_SITIO_IMAGENES, imagenesSitio } from "./festival-datos";
import { instantanea, leerAjuste } from "./db";
import {
  FORMATO_RESPALDO,
  DIR_PORTADAS,
  DIR_CARATULAS,
} from "./respaldo-tipos";

export function listaSegura(carpeta: string): string[] {
  try {
    return fs
      .readdirSync(carpeta)
      .map((f) => nombreSeguro(f))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function limpiarNombreTxt(texto: string): string {
  return texto
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function textoLeeme(canciones: number, letras: number): string {
  return [
    "COPIA DE DATOS — FUGATTI RADIO",
    `Canciones: ${canciones} · letras guardadas: ${letras}`,
    "",
    "Qué trae esta copia:",
    "· biblioteca.json   La biblioteca: título, artista, álbum, portada, duración",
    "· letras.json       TODAS las letras (también las pegadas a mano) e instrumentales",
    "· letras-txt/       Las mismas letras, un .txt legible por canción",
    "· albumes.json      Álbumes del panel (con caratulas-albumes/ si usan imagen)",
    "· cuentas.json      Cuentas del panel — las contraseñas van cifradas: guarda bien este archivo",
    "· estado-radio.json Silencio nocturno programado",
    "· oyentes.json      Historial de audiencia (24 h)",
    "· redes.json        Redes sociales de la radio (si están configuradas)",
    "· config.json       Datos del festival y del acceso (las credenciales de",
    "·                   Spotify NO viajan: hay que volver a capturarlas en el panel)",
    "· portadas/, fotos-cuentas/  Imágenes de la biblioteca y del panel",
    "· imagenes-sitio/    Logo y cartel del festival subidos desde el panel",
    "",
    "Qué NO trae: el audio. Las canciones tienen su propia copia, en partes, en",
    "el mismo lugar del panel donde descargaste esta.",
    "",
    "Cómo restaurar:",
    "1. Entra al panel → Configuración → Datos → «Restaurar una copia de datos»",
    "   y elige este archivo (también acepta el archivo de datos de la biblioteca).",
    "2. Si además se perdió el audio, devuelve primero las canciones con",
    "   «Restaurar canciones» y después esta copia: todo vuelve a su lugar.",
    "",
    "La restauración reconoce cada canción aunque la hayas subido de nuevo:",
    "letras, álbumes y datos se re-emparejan solos, sin duplicar nada.",
    "El PIN maestro y los accesos abiertos no se tocan al restaurar.",
  ].join("\n");
}

export async function construirRespaldo(): Promise<Uint8Array> {
  const canciones = leerBiblioteca();
  const letras = leerIndiceLetras();
  const albumes = leerAlbumes();
  const cuentas = leerCuentasRespaldo();
  const estado = leerEstadoRadio();
  const config = leerAjuste<Record<string, unknown>>("config");

  const entradas: Record<string, Uint8Array> = {
    "respaldo.json": strToU8(
      JSON.stringify(
        {
          formato: FORMATO_RESPALDO,
          creadoISO: new Date().toISOString(),
          canciones: canciones.length,
          letras: Object.keys(letras).length,
          albumes: albumes.length,
        },
        null,
        2,
      ),
    ),
    "biblioteca.json": strToU8(JSON.stringify(canciones, null, 2)),
    "letras.json": strToU8(JSON.stringify(letras, null, 2)),
    "albumes.json": strToU8(JSON.stringify(albumes, null, 2)),
    "cuentas.json": strToU8(JSON.stringify(cuentas, null, 2)),
    "estado-radio.json": strToU8(JSON.stringify(estado, null, 2)),
    "oyentes.json": strToU8(
      JSON.stringify({ puntos: puntosOyentes() }, null, 2),
    ),
    "LEEME.txt": strToU8(
      textoLeeme(canciones.length, Object.keys(letras).length),
    ),
  };

  try {
    const temporal = path.join(
      DIR_BIBLIOTECA,
      "..",
      "tmp",
      `instantanea-${Date.now()}.db`,
    );
    fs.mkdirSync(path.dirname(temporal), { recursive: true });
    instantanea(temporal);
    entradas["base-radio.db"] = new Uint8Array(fs.readFileSync(temporal));
    fs.rmSync(temporal, { force: true });
  } catch {}
  if (config) {
    const sanitizado = { ...(config as Record<string, unknown>) };
    delete sanitizado.spotify;
    entradas["config.json"] = strToU8(JSON.stringify(sanitizado, null, 2));
  }

  const redes = leerRedes();
  if (redes.length) {
    entradas["redes.json"] = strToU8(JSON.stringify({ redes }, null, 2));
  }

  for (const archivo of listaSegura(DIR_PORTADAS)) {
    entradas[`portadas/${archivo}`] = new Uint8Array(
      fs.readFileSync(path.join(DIR_PORTADAS, archivo)),
    );
  }
  for (const archivo of listaSegura(DIR_CARATULAS)) {
    entradas[`caratulas-albumes/${archivo}`] = new Uint8Array(
      fs.readFileSync(path.join(DIR_CARATULAS, archivo)),
    );
  }
  for (const archivo of listaSegura(DIR_FOTOS_CUENTAS)) {
    entradas[`fotos-cuentas/${archivo}`] = new Uint8Array(
      fs.readFileSync(path.join(DIR_FOTOS_CUENTAS, archivo)),
    );
  }
  for (const archivo of imagenesSitio()) {
    entradas[`imagenes-sitio/${archivo}`] = new Uint8Array(
      fs.readFileSync(path.join(DIR_SITIO_IMAGENES, archivo)),
    );
  }

  const usados = new Set<string>();
  for (const entrada of Object.values(letras)) {
    const instrumental = entrada.instrumental === true;
    if (!entrada.letra?.trim() && !instrumental) continue;
    let base = `${limpiarNombreTxt(entrada.artista) || "Artista desconocido"} — ${limpiarNombreTxt(entrada.titulo) || "Sin título"}`;
    if (base.length > 90) base = base.slice(0, 90).trim();
    let nombre = instrumental ? `${base} (instrumental).txt` : `${base}.txt`;
    for (let i = 2; usados.has(nombre); i++) nombre = `${base} (${i}).txt`;
    usados.add(nombre);
    const contenido = instrumental
      ? `${entrada.titulo}\n${entrada.artista}\n\n— Instrumental —\n`
      : `${entrada.titulo}\n${entrada.artista}\n\n${entrada.letra!.trim()}\n`;
    entradas[`letras-txt/${nombre}`] = strToU8(contenido);
  }

  return zipSync(entradas, { level: 6, mtime: new Date() });
}

