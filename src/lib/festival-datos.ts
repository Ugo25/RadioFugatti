import { esImagenValida, motivoRechazoImagen, nombreServidor } from "./subidas";
import { leerAjuste, escribirAjuste } from "./db";
import { finDelDiaDelEvento, leerZona, zonaValida } from "./estado-radio";
import fs from "node:fs";
import path from "node:path";
import {
  BOTONES_RADIO,
  FESTIVAL_DEFECTO,
  LOGO_POR_DEFECTO as FESTIVAL_DEFECTO_LOGO,
  type BotonRadioId,
  type FestivalDatos,
} from "./festival";

export { FESTIVAL_DEFECTO } from "./festival";

const CLAVE_CONFIG = "config";
const DIR_IMAGENES = path.join(process.cwd(), "media", "imagenes");

function leerConfig(): Record<string, unknown> {
  return (leerAjuste<Record<string, unknown>>(CLAVE_CONFIG) ?? {}) as Record<
    string,
    unknown
  >;
}

function escribirConfig(config: Record<string, unknown>): void {
  escribirAjuste(CLAVE_CONFIG, config);
}

function texto(crudo: unknown, maximo: number): string | null {
  if (typeof crudo !== "string") return null;
  const limpio = crudo.trim().replace(/\s+/g, " ").slice(0, maximo);
  return limpio;
}

function url(crudo: unknown, maximo = 300): string | null {
  if (typeof crudo !== "string") return null;
  const limpio = crudo.trim().slice(0, maximo);
  if (!limpio) return "";
  return /^https?:\/\/.+/i.test(limpio) ? limpio : null;
}

function colorHex(crudo: unknown): string | null {
  if (typeof crudo !== "string") return null;
  const limpio = crudo.trim().toLowerCase();
  if (!limpio) return "";
  return /^#[0-9a-f]{6}$/.test(limpio) ? limpio : null;
}

function sanearFestival(crudo: unknown): Partial<FestivalDatos> {
  if (!crudo || typeof crudo !== "object") return {};
  const c = crudo as Record<string, unknown>;
  const sano: Partial<FestivalDatos> = {};

  const textos: [keyof FestivalDatos, number][] = [
    ["nombre", 60],
    ["titulo", 90],
    ["subtitulo", 90],
    ["edicion", 40],
    ["fase", 40],
    ["fechas", 60],
    ["lugar", 90],
    ["direccion", 160],
    ["ciudad", 90],
    ["sobreBoletos", 60],
    ["textoBoletos", 400],
    ["mensajeSinEvento", 120],
  ];
  for (const [campo, maximo] of textos) {
    const valor = texto(c[campo], maximo);

    if (valor !== null) (sano as Record<string, unknown>)[campo] = valor;
  }

  if (typeof c.fechaISO === "string") {
    const limpio = c.fechaISO.trim().slice(0, 40);
    if (!limpio || !Number.isNaN(Date.parse(limpio))) {
      (sano as Record<string, unknown>).fechaISO = limpio;
    }
  }

  const urls: (keyof FestivalDatos)[] = ["urlBoletos", "sitioUrl", "urlCartel"];
  for (const campo of urls) {
    const valor = url(c[campo]);

    if (valor) (sano as Record<string, unknown>)[campo] = valor;
  }

  const passlineViejo = url(c.passlineUrl);
  if (passlineViejo && !(sano as Record<string, unknown>).urlBoletos) {
    (sano as Record<string, unknown>).urlBoletos = passlineViejo;
  }

  const etiqueta = texto(c.etiquetaBoletos, 40);
  if (etiqueta) sano.etiquetaBoletos = etiqueta;

  const rutaImagen = (crudo: unknown): string | null => {
    if (typeof crudo !== "string") return null;
    const limpio = crudo.trim();
    if (!limpio) return "";
    return /^\/api\/radio\/imagen\/[a-z]+-[a-z0-9-]+\.[a-z]+$/.test(limpio)
      ? limpio
      : null;
  };
  const logo = rutaImagen(c.logoUrl);
  if (logo) sano.logoUrl = logo;
  const cartel = rutaImagen(c.cartelUrl);
  if (cartel) sano.cartelUrl = cartel;
  const logoHeader = rutaImagen(c.logoHeaderUrl);
  if (logoHeader === "") delete sano.logoHeaderUrl;
  else if (logoHeader) sano.logoHeaderUrl = logoHeader;

  const colorAcento = colorHex(c.colorAcento);
  if (colorAcento) sano.colorAcento = colorAcento;

  if (typeof c.mensajeCompartir === "string") {
    const limpio = c.mensajeCompartir.trim().slice(0, 280);
    if (limpio) sano.mensajeCompartir = limpio;
  }

  if (Array.isArray(c.sobreParrafos)) {
    const parrafos = c.sobreParrafos
      .filter((p): p is string => typeof p === "string")
      .map((p) => p.trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 5);

    if (parrafos.length) sano.sobreParrafos = parrafos;
  }

  if (Array.isArray(c.cartelLista)) {
    const lista = c.cartelLista
      .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
      .map((e) => ({
        nombre: texto(e.nombre, 70) ?? "",
        nivel:
          e.nivel === "titular" ? ("titular" as const) : ("artista" as const),
      }))
      .filter((e) => e.nombre)
      .slice(0, 20);
    if (lista.length) sano.cartelLista = lista;
  }

  if (zonaValida(c.zonaHoraria)) {
    sano.zonaHoraria = c.zonaHoraria;
  }

  if (
    c.modoEvento === "evento" ||
    c.modoEvento === "sin-evento" ||
    c.modoEvento === "oculto"
  ) {
    sano.modoEvento = c.modoEvento;
  }

  if (Array.isArray(c.botonesOcultos)) {
    const validos = new Set(BOTONES_RADIO.map((b) => b.id));
    const ocultos = [
      ...new Set(
        c.botonesOcultos.filter(
          (b): b is BotonRadioId =>
            typeof b === "string" && validos.has(b as BotonRadioId),
        ),
      ),
    ];
    if (ocultos.length) sano.botonesOcultos = ocultos;
  }

  return sano;
}

export function logoActual(datos: FestivalDatos = leerFestival()): string {
  return datos.logoUrl || FESTIVAL_DEFECTO_LOGO;
}

export function leerFestival(): FestivalDatos {
  const config = leerConfig();
  const guardado = sanearFestival(config.festival);
  // Los nombres guardados venían con el prefijo de la marca («Radio…»):
  // la marca ya está en el logo; el nombre queda limpio.
  const normalizarNombre = (nombre: unknown): string => {
    if (typeof nombre !== "string") return FESTIVAL_DEFECTO.nombre;
    return (
      nombre.replace(/^(?:radio|raddio)\s+/i, "").trim() ||
      FESTIVAL_DEFECTO.nombre
    );
  };

  if (!guardado.modoEvento && guardado.fechaISO) {
    const fin = finDelDiaDelEvento(
      guardado.fechaISO,
      guardado.zonaHoraria || leerZona(),
    );
    if (Number.isFinite(fin) && Date.now() >= fin) {
      try {
        escribirConfig({
          ...config,
          festival: { ...guardado, modoEvento: "sin-evento" },
        });
      } catch {}
      return {
        ...FESTIVAL_DEFECTO,
        ...guardado,
        nombre: normalizarNombre(guardado.nombre ?? FESTIVAL_DEFECTO.nombre),
        modoEvento: "sin-evento",
      };
    }
  }
  const datos = { ...FESTIVAL_DEFECTO, ...guardado };
  return { ...datos, nombre: normalizarNombre(datos.nombre) };
}

export function eventoActivo(datos: FestivalDatos = leerFestival()): boolean {
  if (datos.modoEvento === "sin-evento" || datos.modoEvento === "oculto") {
    return false;
  }
  const fin = datos.fechaISO
    ? finDelDiaDelEvento(datos.fechaISO, datos.zonaHoraria || leerZona())
    : Number.NaN;
  if (datos.modoEvento === "evento") {
    if (!Number.isFinite(fin)) return true;
    return Date.now() < fin;
  }
  if (!Number.isFinite(fin)) return false;
  return Date.now() < fin;
}

export function seccionBoletosVisible(
  datos: FestivalDatos = leerFestival(),
): boolean {
  return datos.modoEvento !== "oculto";
}

export function guardarFestival(cambios: Record<string, unknown>): {
  datos: FestivalDatos;
  ignorados: string[];
} {
  const fusion: Partial<FestivalDatos> = sanearFestival(leerConfig().festival);
  const CAMPOS = new Set(Object.keys(FESTIVAL_DEFECTO));
  const ignorados: string[] = [];

  for (const campo of Object.keys(cambios)) {
    if (campo === "sobreParrafos" && acercaBloqueado()) {
      ignorados.push(campo);
      continue;
    }

    if (campo === "zonaHoraria") {
      const valor = cambios[campo];
      if (typeof valor === "string" && valor.trim()) {
        const limpio = valor.trim().slice(0, 60);
        if (zonaValida(limpio)) fusion.zonaHoraria = limpio;
        else ignorados.push(campo);
      } else {
        delete fusion.zonaHoraria;
      }
      continue;
    }

    if (campo === "modoEvento") {
      const valor = cambios[campo];
      if (valor === "evento" || valor === "sin-evento" || valor === "oculto") {
        fusion.modoEvento = valor;
      } else if (valor === "auto" || valor === "") {
        delete fusion.modoEvento;
      } else if (valor !== undefined && valor !== null) {
        ignorados.push(campo);
      }
      continue;
    }

    if (campo === "botonesOcultos") {
      const valor = cambios[campo];
      if (Array.isArray(valor)) {
        const saneado = sanearFestival({ botonesOcultos: valor });
        if (saneado.botonesOcultos?.length) {
          fusion.botonesOcultos = saneado.botonesOcultos;
        } else {
          delete fusion.botonesOcultos;
        }
      }
      continue;
    }

    if (!CAMPOS.has(campo)) continue;
    const valor = cambios[campo];

    if (campo === "fechaISO") {
      if (typeof valor === "string") {
        const limpio = valor.trim().slice(0, 40);
        if (!limpio || !Number.isNaN(Date.parse(limpio))) {
          (fusion as Record<string, unknown>).fechaISO = limpio;
        } else {
          ignorados.push(campo);
        }
      }
      continue;
    }

    const vacio =
      (typeof valor === "string" && !valor.trim()) ||
      (Array.isArray(valor) && !valor.length);
    if (vacio) {
      (fusion as Record<string, unknown>)[campo] =
        typeof valor === "string" ? "" : [];
      continue;
    }

    const saneado = sanearFestival({ [campo]: valor });
    if (campo in saneado) {
      (fusion as Record<string, unknown>)[campo] =
        saneado[campo as keyof FestivalDatos];
    } else {
      ignorados.push(campo);
    }
  }

  const config = leerConfig();
  config.festival = fusion;
  escribirConfig(config);
  return { datos: leerFestival(), ignorados };
}

export function creditosRadio(): string {
  return (process.env.CREDITOS_RADIO ?? "").trim().slice(0, 200);
}

export function acercaBloqueado(): boolean {
  return process.env.ACERCA_BLOQUEADO === "1";
}

export type CualImagen = "logo" | "cartel" | "logo-header";

const PREFIJO_IMAGEN: Record<CualImagen, string> = {
  logo: "logo",
  cartel: "cartel",
  "logo-header": "logoheader",
};

export function guardarImagenSitio(cual: CualImagen, datos: Buffer): string {
  const imagen = esImagenValida(datos);
  if (!imagen) {
    throw new Error(motivoRechazoImagen(datos));
  }

  const prefijo = PREFIJO_IMAGEN[cual];
  fs.mkdirSync(DIR_IMAGENES, { recursive: true });

  for (const previa of fs.readdirSync(DIR_IMAGENES)) {
    if (previa.startsWith(`${prefijo}-`)) {
      try {
        fs.rmSync(path.join(DIR_IMAGENES, previa));
      } catch {}
    }
  }

  const nombre = nombreServidor(`${prefijo}-`, imagen.ext);
  fs.writeFileSync(path.join(DIR_IMAGENES, nombre), datos);
  return `/api/radio/imagen/${nombre}`;
}

export function imagenesSitio(): string[] {
  try {
    return fs
      .readdirSync(DIR_IMAGENES)
      .filter((f) => /^[a-z]+-[a-z0-9.-]+$/.test(f));
  } catch {
    return [];
  }
}

export const DIR_SITIO_IMAGENES = DIR_IMAGENES;
