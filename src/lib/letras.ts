import { normalizarLetra } from "./letra-formato";
import { buscarPorId, leerBiblioteca } from "./biblioteca";

import { consultaTodas, ejecutar, conexion } from "./db";

function filaAEntrada(valor: string): EntradaLetra | null {
  try {
    const entrada = JSON.parse(valor) as EntradaLetra;
    return entrada && typeof entrada === "object" ? entrada : null;
  } catch {
    return null;
  }
}

const UA = "FugattiRadio/1.0 (Fugatti Propaganda, Mazatlán)";

const VIDA_SIN_LETRA = 24 * 60 * 60 * 1000;

export type EntradaLetra = {
  titulo: string;
  artista: string;
  letra?: string;
  actualizadoISO: string;

  sinLetraISO?: string;

  sinLetraManual?: boolean;
  instrumental?: boolean;
};

export type IndiceLetras = Record<string, EntradaLetra>;

export type ResumenLetras = {
  buscadas: number;
  nuevas: number;
  sinLetra: number;
  conLetra: number;
  instrumentales: number;
  restantes: number;
  total: number;
};

let colaLetras: Promise<unknown> = Promise.resolve();

function enColaLetras<T>(tarea: () => T): Promise<T> {
  const siguiente = colaLetras.then(tarea, tarea);
  colaLetras = siguiente.catch(() => undefined);
  return siguiente;
}

function leerLetras(): IndiceLetras {
  const indice: IndiceLetras = {};
  for (const fila of consultaTodas<{ id: string; texto: string }>(
    "SELECT id, texto FROM letras",
  )) {
    const entrada = filaAEntrada(fila.texto);
    if (entrada) indice[fila.id] = entrada;
  }
  return indice;
}

function escribirLetras(indice: IndiceLetras): void {
  conexion();
  ejecutar("BEGIN IMMEDIATE");
  try {
    ejecutar("DELETE FROM letras");
    const stmt = conexion().prepare(
      "INSERT INTO letras (id, texto) VALUES (?, ?)",
    );
    for (const [id, entrada] of Object.entries(indice)) {
      stmt.run(id, JSON.stringify(entrada));
    }
    ejecutar("COMMIT");
  } catch (error) {
    ejecutar("ROLLBACK");
    throw error;
  }
}

export function letraGuardada(id: string): string | null {
  const entrada = leerLetras()[id];
  return entrada?.letra?.trim() ? entrada.letra : null;
}

export function esInstrumental(id: string): boolean {
  return !!leerLetras()[id]?.instrumental;
}

export function registrarLetra(
  id: string,
  titulo: string,
  artista: string,
  letra: string,
): Promise<void> {
  return enColaLetras(() => {
    const actual = leerLetras();
    actual[id] = {
      titulo,
      artista,
      letra,
      actualizadoISO: new Date().toISOString(),
      instrumental: undefined,
    };
    delete actual[id].instrumental;
    escribirLetras(actual);
  });
}

export function registrarInstrumental(
  id: string,
  titulo: string,
  artista: string,
): Promise<void> {
  return enColaLetras(() => {
    const actual = leerLetras();

    actual[id] = {
      titulo,
      artista,
      actualizadoISO: new Date().toISOString(),
      instrumental: true,
    };
    escribirLetras(actual);
  });
}

export function registrarSinLetraManual(
  id: string,
  titulo: string,
  artista: string,
): void {
  void enColaLetras(() => {
    const actual = leerLetras();
    const previa = actual[id];
    actual[id] = {
      ...(previa ?? {}),
      titulo,
      artista,
      sinLetraManual: true,
      actualizadoISO: new Date().toISOString(),
    };
    delete actual[id].letra;
    delete actual[id].instrumental;
    delete actual[id].sinLetraISO;
    escribirLetras(actual);
  });
}

export function quitarSinLetraManual(id: string): void {
  void enColaLetras(() => {
    const actual = leerLetras();
    if (id in actual) {
      delete actual[id].sinLetraManual;
      delete actual[id].sinLetraISO;
      escribirLetras(actual);
    }
  });
}

export function sinLetraManual(id: string): boolean {
  return leerLetras()[id]?.sinLetraManual === true;
}

export function registrarSinLetraBuscada(
  id: string,
  titulo: string,
  artista: string,
): void {
  void enColaLetras(() => {
    const actual = leerLetras();
    const previa = actual[id];
    if (previa?.sinLetraManual || previa?.letra?.trim() || previa?.instrumental)
      return;
    const sinLetraISO = new Date().toISOString();
    actual[id] = previa?.letra?.trim()
      ? { ...previa, titulo, artista, sinLetraISO }
      : { titulo, artista, sinLetraISO, actualizadoISO: sinLetraISO };
    escribirLetras(actual);
  });
}

export function leerIndiceLetras(): IndiceLetras {
  return leerLetras();
}

export function restaurarLetras(indice: IndiceLetras): Promise<void> {
  return enColaLetras(() => {
    escribirLetras(indice);
  });
}

export function borrarLetra(id: string): Promise<void> {
  return enColaLetras(() => {
    const actual = leerLetras();
    if (id in actual) {
      delete actual[id];
      escribirLetras(actual);
    }
  });
}

export function sinLetraReciente(id: string): boolean {
  const entrada = leerLetras()[id];
  if (!entrada?.sinLetraISO) return false;
  const intento = Date.parse(entrada.sinLetraISO);
  return Number.isFinite(intento) && Date.now() - intento < 10 * 60 * 1000;
}

type ResultadoLrclib = {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
};

function textoDesde(resultado: ResultadoLrclib): string | null {
  const plano = resultado.plainLyrics?.trim();
  const sincronizada = resultado.syncedLyrics?.trim();
  if (!plano && !sincronizada) return null;
  const texto = normalizarLetra(plano || sincronizada!);
  return texto || null;
}

async function pedirLrclib(
  ruta: string,
): Promise<ResultadoLrclib | ResultadoLrclib[] | null> {
  const base = process.env.LRCLIB_BASE ?? "https://lrclib.net";
  try {
    const res = await fetch(`${base}${ruta}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as ResultadoLrclib | ResultadoLrclib[];
  } catch {
    return null;
  }
}

export type LetraEncontrada =
  | { tipo: "letra"; texto: string }
  | { tipo: "instrumental" };

function esInstrumentalLrclib(r: { instrumental?: boolean }): boolean {
  return r.instrumental === true;
}

function aceptable(
  r: { trackName?: string; artistName?: string; duration?: number },
  titulo: string,
  artista: string,
  duracionMs: number,
): boolean {
  const nombreLimpio = (s?: string) =>
    (s ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, "")
      .trim();
  if (nombreLimpio(r.artistName) !== nombreLimpio(artista)) return false;
  if (nombreLimpio(r.trackName) !== nombreLimpio(titulo)) return false;
  if (r.duration && duracionMs > 0) {
    if (Math.abs(r.duration - duracionMs / 1000) > 5) return false;
  }
  return true;
}

export async function buscarLetra(
  titulo: string,
  artista: string,
  duracionMs: number,
): Promise<LetraEncontrada | null> {
  const cruda = artista.split(",")[0].trim();
  const artistaPrimario =
    cruda && !/artista desconocido/i.test(cruda) ? cruda : "";
  if (!artistaPrimario) return null;

  const params = new URLSearchParams({
    track_name: titulo,
    artist_name: artistaPrimario,
  });
  const directa = await pedirLrclib(`/api/get?${params}`);
  if (directa && !Array.isArray(directa)) {
    if (esInstrumentalLrclib(directa)) return { tipo: "instrumental" };
    const texto = textoDesde(directa);
    if (texto) return { tipo: "letra", texto };
  }

  const busqueda = await pedirLrclib(`/api/search?${params}`);
  const lista = Array.isArray(busqueda) ? busqueda : [];
  const exacta = lista.find(
    (r) =>
      (textoDesde(r) || esInstrumentalLrclib(r)) &&
      aceptable(r, titulo, artistaPrimario, duracionMs),
  );
  if (exacta) {
    if (esInstrumentalLrclib(exacta)) return { tipo: "instrumental" };
    const texto = textoDesde(exacta);
    if (texto) return { tipo: "letra", texto };
  }
  return null;
}

export type ResultadoLetra = "nueva" | "ya" | "sin-letra" | "sin-cancion";

export async function actualizarLetra(
  id: string,
  forzar = false,
): Promise<ResultadoLetra> {
  const cancion = buscarPorId(id);
  if (!cancion) return "sin-cancion";

  const indice = leerLetras();
  const entrada = indice[id];
  if (
    !forzar &&
    entrada?.instrumental &&
    entrada.titulo === cancion.titulo &&
    entrada.artista === cancion.artista
  ) {
    return "ya";
  }
  if (
    !forzar &&
    entrada?.letra?.trim() &&
    entrada.titulo === cancion.titulo &&
    entrada.artista === cancion.artista
  ) {
    return "ya";
  }

  if (!forzar && entrada?.sinLetraManual) return "ya";

  const hallazgo = await buscarLetra(
    cancion.titulo,
    cancion.artista,
    cancion.duracionSeg * 1000,
  );
  const ahora = new Date().toISOString();
  if (!hallazgo) {
    await enColaLetras(() => {
      const actual = leerLetras();
      const previa = actual[id];

      if (
        previa?.letra?.trim() ||
        previa?.instrumental ||
        previa?.sinLetraManual
      )
        return;
      actual[id] = {
        ...(previa ?? { titulo: cancion.titulo, artista: cancion.artista }),
        titulo: cancion.titulo,
        artista: cancion.artista,
        sinLetraISO: ahora,
      };
      escribirLetras(actual);
    });
    return "sin-letra";
  }
  if (hallazgo.tipo === "instrumental") {
    await enColaLetras(() => {
      const actual = leerLetras();
      actual[id] = {
        titulo: cancion.titulo,
        artista: cancion.artista,
        actualizadoISO: ahora,
        instrumental: true,
      };
      escribirLetras(actual);
    });
    return "nueva";
  }
  await enColaLetras(() => {
    const actual = leerLetras();
    actual[id] = {
      titulo: cancion.titulo,
      artista: cancion.artista,
      letra: hallazgo.texto,
      actualizadoISO: ahora,
    };
    escribirLetras(actual);
  });
  return "nueva";
}

export async function actualizarLetrasFaltantes(
  presupuestoMs = 45_000,
): Promise<ResumenLetras> {
  const lista = leerBiblioteca();
  const resumen: ResumenLetras = {
    buscadas: 0,
    nuevas: 0,
    sinLetra: 0,
    conLetra: 0,
    instrumentales: 0,
    restantes: 0,
    total: lista.length,
  };
  const inicio = Date.now();
  const indiceInicial = leerLetras();

  for (const cancion of lista) {
    const entrada = indiceInicial[cancion.id];
    const letraAlDia =
      entrada?.letra?.trim() &&
      entrada.titulo === cancion.titulo &&
      entrada.artista === cancion.artista;
    const instrumentalAlDia =
      entrada?.instrumental &&
      entrada.titulo === cancion.titulo &&
      entrada.artista === cancion.artista;
    if (letraAlDia || instrumentalAlDia) {
      resumen.conLetra++;
      if (instrumentalAlDia && !letraAlDia) resumen.instrumentales++;
      continue;
    }

    if (entrada?.sinLetraManual) {
      resumen.sinLetra++;
      continue;
    }

    if (
      /artista desconocido/i.test(cancion.artista) ||
      !cancion.artista.trim()
    ) {
      resumen.sinLetra++;
      continue;
    }
    const falloReciente =
      entrada?.sinLetraISO &&
      Date.now() - new Date(entrada.sinLetraISO).getTime() < VIDA_SIN_LETRA &&
      entrada.titulo === cancion.titulo &&
      entrada.artista === cancion.artista;
    if (falloReciente) {
      resumen.sinLetra++;
      continue;
    }
    if (Date.now() - inicio > presupuestoMs) {
      resumen.restantes++;
      continue;
    }

    const resultado = await actualizarLetra(cancion.id);
    resumen.buscadas++;
    if (resultado === "nueva") resumen.nuevas++;
    else if (resultado === "sin-letra") resumen.sinLetra++;
    else if (resultado === "ya") resumen.conLetra++;
  }
  return resumen;
}
