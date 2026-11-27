import { strFromU8, unzipSync } from "fflate";
import { type CancionBiblioteca } from "./biblioteca";
import { type EntradaLetra, type IndiceLetras } from "./letras";
import { type Album } from "./albumes";
import { type EstadoRadio } from "./estado-radio";
import { type PuntoOyentes } from "./oyentes";
import type { Red } from "./redes-compartir";
import { type EventoAuditoria } from "./auditoria";
import { type EntradasRespaldo } from "./respaldo-tipos";

export type { EntradasRespaldo } from "./respaldo-tipos";

function pistaDesdeRespaldada(crudo: unknown): CancionBiblioteca | null {
  if (!crudo || typeof crudo !== "object") return null;
  const c = crudo as Partial<CancionBiblioteca>;
  if (
    typeof c.id !== "string" ||
    !c.id ||
    typeof c.archivo !== "string" ||
    !c.archivo
  ) {
    return null;
  }
  return {
    id: c.id,
    archivo: c.archivo,
    titulo: typeof c.titulo === "string" && c.titulo ? c.titulo : "Sin título",
    artista:
      typeof c.artista === "string" && c.artista
        ? c.artista
        : "Artista desconocido",
    ...(typeof c.album === "string" && c.album ? { album: c.album } : {}),
    ...(typeof c.albumId === "string" && c.albumId
      ? { albumId: c.albumId }
      : {}),
    ...(typeof c.portada === "string" && c.portada
      ? { portada: c.portada }
      : {}),
    duracionSeg: Number(c.duracionSeg) || 0,
    tamanoBytes: Number(c.tamanoBytes) || 0,
    subidoISO:
      typeof c.subidoISO === "string" ? c.subidoISO : new Date().toISOString(),
    activa: c.activa !== false,
    ...(typeof c.huella === "string" && c.huella ? { huella: c.huella } : {}),
  };
}

function validarBiblio(crudo: unknown): CancionBiblioteca[] {
  return Array.isArray(crudo)
    ? crudo.map(pistaDesdeRespaldada).filter((c): c is CancionBiblioteca => !!c)
    : [];
}

function pareceIndiceLetras(crudo: unknown): crudo is IndiceLetras {
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return false;
  const valores = Object.values(crudo as Record<string, unknown>);
  if (!valores.length) return false;
  return valores.every(
    (v) =>
      !!v &&
      typeof v === "object" &&
      typeof (v as EntradaLetra).titulo === "string" &&
      typeof (v as EntradaLetra).artista === "string",
  );
}

function esEstadoRadio(crudo: unknown): crudo is EstadoRadio {
  return (
    !!crudo &&
    typeof crudo === "object" &&
    !!(crudo as EstadoRadio).nocturno &&
    typeof (crudo as EstadoRadio).nocturno === "object"
  );
}

export function leerRespaldo(datos: Buffer, nombre: string): EntradasRespaldo {
  const esZip =
    nombre.toLowerCase().endsWith(".zip") ||
    (datos.length > 4 && datos[0] === 0x50 && datos[1] === 0x4b);

  if (esZip) {
    const descomprimido = unzipSync(new Uint8Array(datos));
    const archivos = new Map<string, Buffer>();
    let audioIgnorado = 0;
    for (const [ruta, contenido] of Object.entries(descomprimido)) {
      if (ruta.endsWith("/")) continue;

      if (ruta.startsWith("audio/") || ruta.startsWith("canciones/")) {
        audioIgnorado++;
        continue;
      }
      archivos.set(ruta, Buffer.from(contenido));
    }
    const json = (clave: string): unknown => {
      const bytes = archivos.get(clave);
      if (!bytes) return null;
      try {
        return JSON.parse(strFromU8(new Uint8Array(bytes)));
      } catch {
        return null;
      }
    };
    const oyentes = json("oyentes.json") as { puntos?: PuntoOyentes[] } | null;
    const redesCrudas = json("redes.json") as { redes?: Red[] } | null;
    const letrasCrudas = json("letras.json");
    const estadoCrudo = json("estado-radio.json");

    const configCrudo = json("config.json") as { festival?: unknown } | null;
    const festival =
      configCrudo &&
      typeof configCrudo.festival === "object" &&
      configCrudo.festival !== null &&
      !Array.isArray(configCrudo.festival)
        ? (configCrudo.festival as Record<string, unknown>)
        : null;
    const baseRadio = archivos.get("base-radio.db") ?? null;
    let bitacora: EventoAuditoria[] | null = null;
    const jsonl = archivos.get("auditoria.jsonl");
    if (jsonl) {
      try {
        bitacora = strFromU8(new Uint8Array(jsonl))
          .split("\n")
          .filter(Boolean)
          .map((linea) => JSON.parse(linea) as EventoAuditoria)
          .filter(
            (e) =>
              e &&
              typeof e.fechaISO === "string" &&
              typeof e.actor === "string" &&
              typeof e.accion === "string",
          );
      } catch {
        bitacora = null;
      }
    }
    return {
      biblio: validarBiblio(json("biblioteca.json")),
      letras: pareceIndiceLetras(letrasCrudas) ? letrasCrudas : null,
      albumes: Array.isArray(json("albumes.json"))
        ? (json("albumes.json") as Album[])
        : null,
      cuentas: Array.isArray(json("cuentas.json"))
        ? (json("cuentas.json") as unknown[])
        : null,
      estado: esEstadoRadio(estadoCrudo) ? estadoCrudo : null,
      oyentes: Array.isArray(oyentes?.puntos) ? oyentes.puntos : null,
      redes: Array.isArray(redesCrudas?.redes) ? redesCrudas.redes : null,
      festival,
      archivos,
      audioIgnorado,
      baseRadio,
      bitacora,
    };
  }

  const parseado = JSON.parse(strFromU8(new Uint8Array(datos)));
  if (Array.isArray(parseado)) {
    return {
      biblio: validarBiblio(parseado),
      letras: null,
      albumes: null,
      cuentas: null,
      estado: null,
      oyentes: null,
      redes: null,
      festival: null,
      archivos: new Map(),
      audioIgnorado: 0,
      baseRadio: null,
      bitacora: null,
    };
  }
  if (parseado && typeof parseado === "object") {
    const objeto = parseado as Record<string, unknown>;
    const biblio = validarBiblio(objeto.canciones ?? objeto.biblioteca);
    const letrasCrudo = objeto.letras;
    const oyentes = objeto.oyentes as { puntos?: PuntoOyentes[] } | undefined;
    const redesCrudo = (objeto["redes.json"] ?? objeto.redes) as
      | { redes?: Red[] }
      | Red[]
      | undefined;
    return {
      biblio,
      letras: pareceIndiceLetras(letrasCrudo) ? letrasCrudo : null,
      albumes: Array.isArray(objeto.albumes)
        ? (objeto.albumes as Album[])
        : null,
      cuentas: Array.isArray(objeto.cuentas)
        ? (objeto.cuentas as unknown[])
        : null,
      estado: esEstadoRadio(objeto["estado-radio"] ?? objeto.estado)
        ? ((objeto["estado-radio"] ?? objeto.estado) as EstadoRadio)
        : null,
      oyentes: oyentes && Array.isArray(oyentes.puntos) ? oyentes.puntos : null,
      redes: Array.isArray(redesCrudo)
        ? (redesCrudo as Red[])
        : Array.isArray((redesCrudo as { redes?: Red[] })?.redes)
          ? (redesCrudo as { redes: Red[] }).redes
          : null,
      festival: null,
      archivos: new Map(),
      audioIgnorado: 0,
      baseRadio: null,
      bitacora: null,
    };
  }
  throw new Error(
    "Ese archivo no parece una copia de la radio: revisa que sea el archivo que descargaste del panel.",
  );
}

