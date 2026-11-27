import fs from "node:fs";
import path from "node:path";
import type { CancionBiblioteca } from "./biblioteca";
import { leerBiblioteca, escribirBiblioteca } from "./biblioteca";
import { leerAlbumes } from "./albumes";

const DIR_BIBLIOTECA = path.join(process.cwd(), "media", "biblioteca");

function sanearNombre(nombre: string): string {
  const limpio = nombre
    .replace(/[/\\]/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return limpio || "Sin nombre";
}

export function carpetaDe(artista: string, album: string): string {
  const partes = [sanearNombre(artista), sanearNombre(album)]
    .map((p) => p.replace(/^\.+$/, "sin-nombre"))
    .filter(Boolean);
  return partes.join("/");
}

function rutaSegura(relativa: string): string | null {
  const absoluta = path.resolve(DIR_BIBLIOTECA, relativa);
  if (
    absoluta !== DIR_BIBLIOTECA &&
    !absoluta.startsWith(DIR_BIBLIOTECA + path.sep)
  ) {
    return null;
  }
  return absoluta;
}

export function crearCarpetaParaAlbum(artista: string, album: string): string {
  let relativa = carpetaDe(artista, album);
  let absoluta = rutaSegura(relativa);
  if (!absoluta) return carpetaSegura();
  let intento = 1;
  while (fs.existsSync(absoluta)) {
    const marcador = path.join(absoluta, ".album.json");
    if (fs.existsSync(marcador)) {
      const marcadorDatos = JSON.parse(fs.readFileSync(marcador, "utf8")) as {
        album?: string;
      };
      if (marcadorDatos.album === album) return relativa;
    }
    intento++;
    relativa = `${carpetaDe(artista, album)} (${intento})`;
    absoluta = rutaSegura(relativa) ?? carpetaSegura();
    if (intento > 50) return relativa;
  }
  fs.mkdirSync(absoluta, { recursive: true });
  return relativa;
}

function carpetaSegura(): string {
  const caida = path.join(DIR_BIBLIOTECA, "sin-clasificar");
  fs.mkdirSync(caida, { recursive: true });
  return "sin-clasificar";
}

function yaViveAhi(cancion: CancionBiblioteca, carpeta: string): boolean {
  return path.posix.dirname(cancion.archivo) === carpeta;
}

export function asignarCarpeta(
  cancion: CancionBiblioteca,
  albumId: string,
  artista: string,
): CancionBiblioteca {
  const album = leerAlbumes().find((a) => a.id === albumId);
  if (!album) return cancion;
  const carpeta = crearCarpetaParaAlbum(artista, album.nombre);
  if (yaViveAhi(cancion, carpeta)) return cancion;
  const origen = path.join(DIR_BIBLIOTECA, cancion.archivo);
  const destino = path.join(
    DIR_BIBLIOTECA,
    carpeta,
    path.basename(cancion.archivo),
  );
  const destinoRel = `${carpeta}/${path.basename(cancion.archivo)}`;
  if (fs.existsSync(origen)) {
    const carpetaAbs = rutaSegura(carpeta);
    if (!carpetaAbs) return cancion;
    fs.mkdirSync(carpetaAbs, { recursive: true });
    try {
      fs.renameSync(origen, destino);
    } catch {
      return cancion;
    }
  }
  const movida = { ...cancion, archivo: destinoRel, albumId };
  const canciones = cancionesActuales();
  const i = canciones.findIndex((c) => c.id === cancion.id);
  if (i >= 0) {
    canciones[i] = movida;
    escribirCanciones(canciones);
  }
  return movida;
}

export function devolverCancionesALaRaiz(albumId: string): void {
  const canciones = cancionesActuales();
  let cambio = false;
  for (const c of canciones) {
    if (c.albumId !== albumId) continue;
    delete c.albumId;
    const carpeta = path.posix.dirname(c.archivo);
    if (carpeta === "." || carpeta === "") continue;
    const origen = path.join(DIR_BIBLIOTECA, c.archivo);
    const destino = path.join(DIR_BIBLIOTECA, path.basename(c.archivo));
    try {
      if (fs.existsSync(origen) && origen !== destino) {
        fs.renameSync(origen, destino);
      }
      c.archivo = path.basename(c.archivo);
      cambio = true;
    } catch {}
  }
  if (cambio) escribirCanciones(canciones);
}

export function renombrarCarpeta(
  albumId: string,
  nombreNuevo: string,
): string | null {
  const album = leerAlbumes().find((a) => a.id === albumId);
  if (!album) return null;

  const canciones = cancionesActuales();
  const vive = canciones.find((c) => c.albumId === albumId);
  if (!vive) return null;
  const carpetaVieja = path.posix.dirname(vive.archivo);
  if (carpetaVieja === "." || carpetaVieja === "") return null;

  const artista = vive.artista;
  const carpetaNueva = crearCarpetaParaAlbum(artista, nombreNuevo);
  const viejaAbs = rutaSegura(carpetaVieja);
  const nuevaAbs = rutaSegura(carpetaNueva);
  if (!viejaAbs || !nuevaAbs || viejaAbs === nuevaAbs) return carpetaNueva;
  try {
    fs.mkdirSync(path.dirname(nuevaAbs), { recursive: true });
    fs.renameSync(viejaAbs, nuevaAbs);
  } catch {
    return null;
  }

  for (const c of canciones) {
    if (c.albumId === albumId) {
      c.archivo = `${carpetaNueva}/${path.posix.basename(c.archivo)}`;
    }
  }
  escribirCanciones(canciones);
  return carpetaNueva;
}

function cancionesActuales(): CancionBiblioteca[] {
  return leerBiblioteca();
}

function escribirCanciones(lista: CancionBiblioteca[]): void {
  escribirBiblioteca(lista);
}

export function previaOrganizar(): {
  id: string;
  titulo: string;
  artista: string;
  de: string;
  a: string;
}[] {
  const canciones = cancionesActuales();
  const albumesLista = leerAlbumes();
  const cambios: {
    id: string;
    titulo: string;
    artista: string;
    de: string;
    a: string;
  }[] = [];
  for (const c of canciones) {
    if (!c.albumId) continue;
    const album = albumesLista.find((a) => a.id === c.albumId);
    if (!album) continue;
    const carpeta = carpetaDe(c.artista, album.nombre);
    if (yaViveAhi(c, carpeta)) continue;
    cambios.push({
      id: c.id,
      titulo: c.titulo,
      artista: c.artista,
      de: c.archivo,
      a: `${carpeta}/${path.posix.basename(c.archivo)}`,
    });
  }
  return cambios;
}

export function organizarBiblioteca(): { movidas: number; fallidas: number } {
  const previa = previaOrganizar();
  const canciones = cancionesActuales();
  let movidas = 0;
  let fallidas = 0;
  for (const cambio of previa) {
    const cancion = canciones.find((c) => c.id === cambio.id);
    if (!cancion) continue;
    const origen = path.join(DIR_BIBLIOTECA, cancion.archivo);
    const destinoAbs = rutaSegura(cambio.a);
    if (!destinoAbs) {
      fallidas++;
      continue;
    }
    try {
      fs.mkdirSync(path.dirname(destinoAbs), { recursive: true });
      fs.renameSync(origen, destinoAbs);
      cancion.archivo = cambio.a;
      movidas++;
    } catch {
      fallidas++;
    }
  }
  if (movidas) escribirCanciones(canciones);
  return { movidas, fallidas };
}
