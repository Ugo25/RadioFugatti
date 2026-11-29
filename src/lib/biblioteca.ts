import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseFile } from "music-metadata";
import { mapaNombresAlbumes } from "./albumes";
import { credencialesSpotify } from "./integraciones";
import { obtenerToken } from "./programacion";
import type { PistaSenal } from "./programacion";
import { esAudioValido } from "./subidas";
import { convertirAMp3 } from "./convertir-audio";
import { consultaTodas, ejecutar, conexion, consultaUnica } from "./db";

export const DIR_BIBLIOTECA = path.join(process.cwd(), "media", "biblioteca");
const DIR_PORTADAS = path.join(DIR_BIBLIOTECA, "portadas");
// Mientras una subida se convierte, vive aquí: al terminar, en la biblioteca
// solo entra el MP3 resultante (o el original si la conversión falló).
const DIR_TMP_CONVERSION = path.join(process.cwd(), "media", "tmp");

function moverArchivo(origen: string, destino: string): void {
  try {
    fs.renameSync(origen, destino);
  } catch {
    fs.copyFileSync(origen, destino);
    fs.rmSync(origen, { force: true });
  }
}

export const TAMANO_MAXIMO = 60 * 1024 * 1024;

const TIPOS: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
};

export type CancionBiblioteca = {
  id: string;
  archivo: string;
  titulo: string;
  artista: string;
  album?: string;
  albumId?: string;
  portada?: string;
  duracionSeg: number;
  duracionMs?: number;
  tamanoBytes: number;
  subidoISO: string;
  activa: boolean;
  huella?: string;
};

function asegurarCarpetas(): void {
  fs.mkdirSync(DIR_PORTADAS, { recursive: true });
}

export function nombreSeguro(archivo: string): string {
  const base = path.basename(archivo);
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(base) ? base : "";
}

export function tipoDe(archivo: string): string {
  const ext = path.extname(archivo).toLowerCase();
  return TIPOS[ext] ?? "application/octet-stream";
}

export function esArchivoAudio(archivo: string): boolean {
  return !!TIPOS[path.extname(archivo).toLowerCase()];
}

async function buscarPortadaSpotify(
  titulo: string,
  artista: string,
  duracionSeg: number,
): Promise<string | undefined> {
  try {
    const credenciales = credencialesSpotify();
    if (!credenciales) return undefined;
    const token = await obtenerToken();
    const params = new URLSearchParams({
      q: `track:${titulo} artist:${artista}`,
      type: "track",
      limit: "5",
      market: "MX",
    });
    const res = await fetch(`https://api.spotify.com/v1/search?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      tracks?: {
        items?: {
          name?: string;
          artists?: { name?: string }[];
          duration_ms: number;
          album?: { images?: { url: string }[] };
        }[];
      };
    };
    const candidatas = (json.tracks?.items ?? []).filter(
      (t) => t.album?.images?.length,
    );
    if (!candidatas.length) return undefined;
    candidatas.sort(
      (a, b) =>
        Math.abs(a.duration_ms / 1000 - duracionSeg) -
        Math.abs(b.duration_ms / 1000 - duracionSeg),
    );
    const mejor = candidatas[0];
    if (
      duracionSeg > 0 &&
      Math.abs(mejor.duration_ms / 1000 - duracionSeg) <= 8
    ) {
      return mejor.album?.images?.[0]?.url;
    }
    const nombreExacto = llaveDuplicado(titulo);
    const artistaPrimario = artista.split(",")[0].trim();
    const artistaExacto = llaveDuplicado(artistaPrimario);
    const exactas = candidatas
      .filter(
        (t) =>
          llaveDuplicado(t.name ?? "") === nombreExacto &&
          llaveDuplicado(t.artists?.[0]?.name ?? "") === artistaExacto,
      )
      .sort(
        (a, b) =>
          Math.abs(a.duration_ms / 1000 - duracionSeg) -
          Math.abs(b.duration_ms / 1000 - duracionSeg),
      );
    const elegida = exactas[0];
    if (
      elegida &&
      duracionSeg > 0 &&
      Math.abs(elegida.duration_ms / 1000 - duracionSeg) <= 75
    ) {
      return elegida.album?.images?.[0]?.url;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const COLUMNAS = `
  id, archivo, titulo, artista, album, albumId, portada,
  duracionSeg, duracionMs, tamanoBytes, subidoISO, activa, huella
` as const;

type FilaCancion = Record<string, unknown>;

function filaACancion(fila: Record<string, unknown>): CancionBiblioteca {
  return {
    id: String(fila.id),
    archivo: String(fila.archivo),
    titulo: String(fila.titulo),
    artista: String(fila.artista ?? ""),
    album: fila.album ? String(fila.album) : undefined,
    albumId: fila.albumId ? String(fila.albumId) : undefined,
    portada: fila.portada ? String(fila.portada) : undefined,
    duracionSeg: Number(fila.duracionSeg),
    duracionMs: Number(fila.duracionMs) || undefined,
    tamanoBytes: Number(fila.tamanoBytes),
    subidoISO: String(fila.subidoISO),
    activa: Number(fila.activa) === 1,
    huella: fila.huella ? String(fila.huella) : undefined,
  };
}

function avanzarSello(): void {
  ejecutar("UPDATE sello_biblioteca SET sello = sello + 1 WHERE id = 1");
}

export function selloBiblioteca(): number {
  const fila = consultaUnica<{ sello: number }>(
    "SELECT sello FROM sello_biblioteca WHERE id = 1",
  );
  return fila ? Number(fila.sello) : 0;
}

export function leerBiblioteca(): CancionBiblioteca[] {
  return (
    consultaTodas<FilaCancion>(`SELECT ${COLUMNAS} FROM canciones`) ?? []
  ).map(filaACancion);
}

export function buscarPorArchivo(archivo: string): CancionBiblioteca | null {
  const fila = consultaUnica<FilaCancion>(
    `SELECT ${COLUMNAS} FROM canciones WHERE archivo = ?`,
    [archivo],
  );
  return fila ? filaACancion(fila) : null;
}

export function buscarPorId(id: string): CancionBiblioteca | null {
  const fila = consultaUnica<FilaCancion>(
    `SELECT ${COLUMNAS} FROM canciones WHERE id = ?`,
    [id],
  );
  return fila ? filaACancion(fila) : null;
}

let cola: Promise<unknown> = Promise.resolve();

function enCola<T>(tarea: () => Promise<T> | T): Promise<T> {
  const siguiente = cola.then(tarea, tarea);
  cola = siguiente.catch(() => undefined);
  return siguiente;
}

function escribirIndice(lista: CancionBiblioteca[]): void {
  asegurarCarpetas();
  vaciarHuellas();
  conexion();
  ejecutar("BEGIN IMMEDIATE");
  try {
    ejecutar("DELETE FROM canciones");
    const stmt = conexion().prepare(
      `INSERT INTO canciones (${COLUMNAS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of lista) {
      if (!c || !c.id || !c.archivo) continue;
      stmt.run(
        c.id,
        c.archivo,
        c.titulo,
        c.artista ?? "",
        c.album ?? "",
        c.albumId ?? null,
        c.portada ?? null,
        c.duracionSeg,
        c.duracionMs ?? 0,
        c.tamanoBytes,
        c.subidoISO,
        c.activa ? 1 : 0,
        c.huella ?? null,
      );
    }
    ejecutar("COMMIT");
  } catch (error) {
    ejecutar("ROLLBACK");
    throw error;
  }
  avanzarSello();
}

export function escribirBiblioteca(lista: CancionBiblioteca[]): void {
  escribirIndice(lista.filter((c) => c && c.id && c.archivo));
}

export function huellaDeCancion(cancion: CancionBiblioteca): string | null {
  return huellaDe(cancion);
}

export async function recalibrarDuracionesBiblioteca(): Promise<number> {
  const pendientes = leerBiblioteca().filter((c) => !c.duracionMs);
  const precisas: { id: string; archivo: string; duracionMs: number }[] = [];

  for (const cancion of pendientes) {
    const archivo = nombreSeguro(cancion.archivo);
    if (!archivo) continue;
    try {
      const meta = await parseFile(path.join(DIR_BIBLIOTECA, archivo), {
        duration: true,
      });
      const duracionMs = Math.round((meta.format.duration ?? 0) * 1000);
      if (duracionMs > 0) {
        precisas.push({ id: cancion.id, archivo, duracionMs });
      }
    } catch (error) {
      console.warn(
        `[biblioteca] no se pudo precisar la duración de «${cancion.titulo}»:`,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  if (!precisas.length) return 0;
  return enCola(() => {
    const db = conexion();
    const actualizar = db.prepare(
      "UPDATE canciones SET duracionMs = ? WHERE id = ? AND archivo = ? AND duracionMs = 0",
    );
    db.exec("BEGIN IMMEDIATE");
    let cambiadas = 0;
    try {
      for (const pista of precisas) {
        cambiadas += Number(
          actualizar.run(pista.duracionMs, pista.id, pista.archivo).changes,
        );
      }
      if (cambiadas) avanzarSello();
      db.exec("COMMIT");
      return cambiadas;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
}

export function archivosAudioEnDisco(): Set<string> {
  try {
    return new Set(
      fs
        .readdirSync(DIR_BIBLIOTECA)
        .filter((f) => TIPOS[path.extname(f).toLowerCase()]),
    );
  } catch {
    return new Set();
  }
}

export function llaveDuplicado(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const huellasCalculadas = new Map<string, string>();

export function vaciarHuellas(): void {
  huellasCalculadas.clear();
}

function huellaDe(cancion: CancionBiblioteca): string | null {
  if (cancion.huella) return cancion.huella;
  const enMemoria = huellasCalculadas.get(cancion.id);
  if (enMemoria) return enMemoria;
  try {
    const ruta = path.join(DIR_BIBLIOTECA, cancion.archivo);
    const datos = fs.readFileSync(ruta);
    const huella = crypto.createHash("sha256").update(datos).digest("hex");
    huellasCalculadas.set(cancion.id, huella);
    return huella;
  } catch {
    return null;
  }
}

function buscarDuplicado(
  lista: CancionBiblioteca[],
  huella: string,
  titulo: string,
  artista: string,
  duracionSeg: number,
): CancionBiblioteca | null {
  const t = llaveDuplicado(titulo);
  const a = llaveDuplicado(artista);
  for (const cancion of lista) {
    if (huella && huellaDe(cancion) === huella) return cancion;
    if (
      t &&
      duracionSeg > 0 &&
      cancion.duracionSeg > 0 &&
      llaveDuplicado(cancion.titulo) === t &&
      llaveDuplicado(cancion.artista) === a &&
      Math.abs(cancion.duracionSeg - duracionSeg) <= 3
    ) {
      return cancion;
    }
  }
  return null;
}

export async function agregarArchivo(
  datos: Buffer,
  nombreOriginal: string,
): Promise<CancionBiblioteca> {
  return enCola(async () => {
    asegurarCarpetas();

    const audio = esAudioValido(datos);
    if (!audio) {
      throw new Error(
        "formato no admitido o archivo dañado (usa MP3, M4A, FLAC, OGG o WAV)",
      );
    }
    const ext = audio.ext;
    if (!TIPOS[ext]) {
      throw new Error("formato no admitido (usa MP3, M4A, FLAC, OGG o WAV)");
    }
    if (!datos.length) throw new Error("el archivo llegó vacío");
    if (datos.length > TAMANO_MAXIMO) {
      throw new Error("el archivo pasa de 60 MB");
    }

    const id = `b-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;

    // El archivo subido se trabaja en media/tmp: se leen sus etiquetas y su
    // portada, y se convierte a MP3 CBR sin portada incrustada. En la
    // biblioteca solo entra el resultado (o el original si ffmpeg falla).
    fs.mkdirSync(DIR_TMP_CONVERSION, { recursive: true });
    const tmpEntrada = path.join(DIR_TMP_CONVERSION, `${id}-entrada${ext}`);
    const tmpSalida = path.join(DIR_TMP_CONVERSION, `${id}-salida.mp3`);
    fs.writeFileSync(tmpEntrada, datos);

    let titulo = path
      .basename(nombreOriginal, path.extname(nombreOriginal))
      .replace(/_+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    let artista = "";
    let album = "";
    let duracionSeg = 0;
    let duracionMs = 0;
    let portada: string | undefined;

    try {
      const meta = await parseFile(tmpEntrada, { duration: true });
      titulo = meta.common.title?.trim() || titulo;
      artista =
        meta.common.artist?.trim() || meta.common.albumartist?.trim() || "";
      album = meta.common.album?.trim() || "";
      duracionMs = Math.round((meta.format.duration ?? 0) * 1000);
      duracionSeg = Math.round(duracionMs / 1000);
      const foto = meta.common.picture?.[0];
      if (foto?.data?.length) {
        const extFoto = foto.format.includes("png") ? "png" : "jpg";
        const nombreFoto = `${id}.${extFoto}`;
        fs.writeFileSync(
          path.join(DIR_PORTADAS, nombreFoto),
          Buffer.from(foto.data),
        );
        portada = `/api/biblioteca/portada/${nombreFoto}`;
      }
    } catch {}

    let archivo: string;
    let ruta: string;
    let datosFinales: Buffer;
    try {
      const convertido = await convertirAMp3(tmpEntrada, tmpSalida);
      if (convertido) {
        archivo = `${id}.mp3`;
        ruta = path.join(DIR_BIBLIOTECA, archivo);
        moverArchivo(tmpSalida, ruta);
        datosFinales = fs.readFileSync(/*turbopackIgnore: true*/ ruta);
        try {
          const meta = await parseFile(ruta, { duration: true });
          const realMs = Math.round((meta.format.duration ?? 0) * 1000);
          if (realMs > 0) {
            duracionMs = realMs;
            duracionSeg = Math.round(realMs / 1000);
          }
        } catch {}
      } else {
        console.warn(
          `[biblioteca] no se pudo convertir «${nombreOriginal}»: se guarda el original`,
        );
        archivo = `${id}${ext}`;
        ruta = path.join(DIR_BIBLIOTECA, archivo);
        moverArchivo(tmpEntrada, ruta);
        datosFinales = datos;
      }
    } finally {
      fs.rmSync(tmpEntrada, { force: true });
      fs.rmSync(tmpSalida, { force: true });
    }

    // La huella es la del archivo que queda guardado: los respaldos la
    // comprueban contra el contenido real del archivo.
    const huella = crypto
      .createHash("sha256")
      .update(datosFinales)
      .digest("hex");

    const previa = leerBiblioteca();
    const duplicada = buscarDuplicado(
      previa,
      huella,
      titulo,
      artista,
      duracionSeg,
    );
    if (duplicada) {
      try {
        fs.rmSync(ruta, { force: true });
      } catch {}
      throw new Error(
        `ya está en la biblioteca: «${duplicada.titulo}» de ${duplicada.artista}`,
      );
    }

    if (!portada && artista && duracionSeg > 0) {
      portada = await buscarPortadaSpotify(titulo, artista, duracionSeg);
    }

    const cancion: CancionBiblioteca = {
      id,
      archivo,
      titulo: titulo || "Sin título",
      artista: artista || "Artista desconocido",
      album: album || undefined,
      portada,
      duracionSeg,
      duracionMs,
      tamanoBytes: datosFinales.length,
      subidoISO: new Date().toISOString(),
      activa: true,
      huella,
    };
    let listaFinal = previa;
    if (previa.some((c) => !c.huella)) {
      listaFinal = previa.map((c) => ({
        ...c,
        huella: c.huella ?? huellasCalculadas.get(c.id) ?? c.huella,
      }));
    }
    escribirIndice([...listaFinal, cancion]);
    return cancion;
  });
}

export function editarCancion(
  id: string,
  cambios: {
    titulo?: string;
    artista?: string;
    album?: string;
    albumId?: string | null;
    activa?: boolean;
  },
): CancionBiblioteca | null {
  const lista = leerBiblioteca();
  const i = lista.findIndex((c) => c.id === id);
  if (i < 0) return null;
  if (typeof cambios.titulo === "string" && cambios.titulo.trim()) {
    lista[i].titulo = cambios.titulo.trim().slice(0, 120);
  }
  if (typeof cambios.artista === "string" && cambios.artista.trim()) {
    lista[i].artista = cambios.artista.trim().slice(0, 120);
  }
  if (typeof cambios.album === "string") {
    const limpio = cambios.album.trim().slice(0, 120);
    if (limpio) lista[i].album = limpio;
    else delete lista[i].album;
  }
  if (cambios.albumId !== undefined) {
    if (cambios.albumId) lista[i].albumId = cambios.albumId;
    else delete lista[i].albumId;
  }
  if (typeof cambios.activa === "boolean") {
    lista[i].activa = cambios.activa;
  }
  escribirIndice(lista);
  return lista[i];
}

export function eliminarCancion(id: string): boolean {
  const lista = leerBiblioteca();
  const cancion = lista.find((c) => c.id === id);
  if (!cancion) return false;
  try {
    fs.rmSync(path.join(DIR_BIBLIOTECA, cancion.archivo), { force: true });
  } catch {}
  if (cancion.portada) {
    try {
      fs.rmSync(path.join(DIR_PORTADAS, path.basename(cancion.portada)), {
        force: true,
      });
    } catch {}
  }
  escribirIndice(lista.filter((c) => c.id !== id));
  return true;
}

export async function adoptarArchivoDeRespaldo(
  rutaTemporal: string,
  info: {
    huella: string;
    tamanoBytes: number;
    titulo?: string;
    artista?: string;
    album?: string;
    duracionSeg?: number;
  },
): Promise<CancionBiblioteca> {
  return enCola(async () => {
    asegurarCarpetas();
    const ext = path.extname(rutaTemporal).toLowerCase();
    if (!TIPOS[ext]) {
      throw new Error("formato no admitido (usa MP3, M4A, FLAC, OGG o WAV)");
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(rutaTemporal);
    } catch {
      throw new Error("el archivo temporal desapareció");
    }
    if (!stat.size) throw new Error("el archivo llegó vacío");
    if (stat.size > TAMANO_MAXIMO) {
      throw new Error("el archivo pasa de 60 MB");
    }

    const id = `b-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
    const archivo = `${id}${ext}`;
    const ruta = path.join(DIR_BIBLIOTECA, archivo);

    fs.renameSync(rutaTemporal, ruta);

    let titulo = "";
    let artista = "";
    let album = "";
    let duracionSeg = 0;
    let duracionMs = 0;
    let portada: string | undefined;
    try {
      const meta = await parseFile(ruta, { duration: true });
      titulo = meta.common.title?.trim() || "";
      artista =
        meta.common.artist?.trim() || meta.common.albumartist?.trim() || "";
      album = meta.common.album?.trim() || "";
      duracionMs = Math.round((meta.format.duration ?? 0) * 1000);
      duracionSeg = Math.round(duracionMs / 1000);
      const foto = meta.common.picture?.[0];
      if (foto?.data?.length) {
        const extFoto = foto.format.includes("png") ? "png" : "jpg";
        const nombreFoto = `${id}.${extFoto}`;
        fs.writeFileSync(
          path.join(DIR_PORTADAS, nombreFoto),
          Buffer.from(foto.data),
        );
        portada = `/api/biblioteca/portada/${nombreFoto}`;
      }
    } catch {}

    titulo = info.titulo || titulo || "Sin título";
    artista = info.artista || artista || "Artista desconocido";
    album = info.album || album;
    if (duracionMs <= 0 && info.duracionSeg) {
      duracionSeg = info.duracionSeg;
      duracionMs = Math.round(info.duracionSeg * 1000);
    }

    const previa = leerBiblioteca();
    const duplicada = buscarDuplicado(
      previa,
      info.huella,
      titulo,
      artista,
      duracionSeg,
    );
    if (duplicada) {
      try {
        fs.rmSync(ruta, { force: true });
      } catch {}
      throw new Error(
        `ya está en la biblioteca: «${duplicada.titulo}» de ${duplicada.artista}`,
      );
    }

    const cancion: CancionBiblioteca = {
      id,
      archivo,
      titulo,
      artista,
      ...(album ? { album } : {}),
      portada,
      duracionSeg,
      duracionMs,
      tamanoBytes: stat.size,
      subidoISO: new Date().toISOString(),
      activa: true,
      huella: info.huella,
    };
    let listaFinal = previa;
    if (previa.some((c) => !c.huella)) {
      listaFinal = previa.map((c) => ({
        ...c,
        huella: c.huella ?? huellasCalculadas.get(c.id) ?? c.huella,
      }));
    }
    escribirIndice([...listaFinal, cancion]);
    return cancion;
  });
}

export async function reintentarPortada(
  id: string,
): Promise<CancionBiblioteca | null> {
  const cancion = buscarPorId(id);
  if (!cancion) return null;
  if (cancion.portada?.startsWith("/api/biblioteca/portada/")) return cancion;
  if (cancion.duracionSeg <= 0) return cancion;
  const url = await buscarPortadaSpotify(
    cancion.titulo,
    cancion.artista,
    cancion.duracionSeg,
  );
  if (!url || url === cancion.portada) return cancion;
  return enCola(() => {
    const lista = leerBiblioteca();
    const i = lista.findIndex((c) => c.id === id);
    if (i < 0) return null;
    lista[i].portada = url;
    escribirIndice(lista);
    return lista[i];
  });
}

export function quitarAlbumDeCanciones(albumId: string): number {
  const lista = leerBiblioteca();
  let cambiadas = 0;
  for (const cancion of lista) {
    if (cancion.albumId === albumId) {
      delete cancion.albumId;
      cambiadas++;
    }
  }
  if (cambiadas) escribirIndice(lista);
  return cambiadas;
}

function mulberry32(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function semillaDelDia(): number {
  return Math.floor(Date.now() / 86_400_000) ^ 0x9e3779b9;
}

function semillaBiblioteca(lista: CancionBiblioteca[]): number {
  let h = 0;
  for (const c of lista) {
    for (let i = 0; i < c.id.length; i++) {
      h = (Math.imul(h, 31) + c.id.charCodeAt(i)) | 0;
    }
    h = (h + (c.activa ? 7 : 13)) | 0;
  }
  return (semillaDelDia() ^ h) >>> 0;
}

export async function pistasSenalBiblioteca(): Promise<PistaSenal[]> {
  const activas = leerBiblioteca().filter((c) => c.activa && c.duracionSeg > 0);
  const nombresAlbumes = mapaNombresAlbumes();
  const azar = mulberry32(semillaBiblioteca(activas));
  const orden = [...activas];
  for (let i = orden.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  return orden.map((c) => {
    const pista: PistaSenal = {
      id: `biblio:${c.id}`,
      uri: "",
      titulo: c.titulo,
      artista: c.artista,
      album:
        (c.albumId ? nombresAlbumes[c.albumId] : undefined) ?? c.album ?? "",
      portada: c.portada,
      duracionMs: c.duracionMs || c.duracionSeg * 1000,
      origen: "biblioteca",
      // `plano=1`: el audio sin la etiqueta ID3v2 inicial (ver la ruta del audio).
      audioUrl: `/api/biblioteca/audio/${c.archivo}?plano=1`,
    };
    return pista;
  });
}
