import fs from "node:fs";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import {
  leerAjuste,
  escribirAjuste,
  consultaUnica,
  conCandadoPesado,
} from "./db";
import { registrarEvento } from "./auditoria";
import { leerZona } from "./estado-radio";
import { construirRespaldo } from "./respaldo";

export type FrecuenciaCopias = "6h" | "12h" | "diaria" | "semanal" | "nunca";

export type AjustesCopias = {
  activada: boolean;
  frecuencia: FrecuenciaCopias;

  hora: string;

  conservar: number;
};

const CLAVE_AJUSTES = "copiasAutomaticas";
const CLAVE_HISTORIAL = "copiasAutomaticasHistorial";

const DEFECTO: AjustesCopias = {
  activada: true,
  frecuencia: "diaria",
  hora: "03:00",
  conservar: 14,
};

const FRECUENCIAS: Record<FrecuenciaCopias, number> = {
  "6h": 6 * 60 * 60 * 1000,
  "12h": 12 * 60 * 60 * 1000,
  diaria: 24 * 60 * 60 * 1000,
  semanal: 7 * 24 * 60 * 60 * 1000,

  nunca: Number.POSITIVE_INFINITY,
};

export function respaldosDir(): string {
  return process.env.RESPALDOS_DIR
    ? path.resolve(process.env.RESPALDOS_DIR)
    : path.join(process.cwd(), "respaldos");
}

export const ACTOR_SISTEMA = "Sistema";

const HORA_VALIDA = /^([01]\d|2[0-3]):[0-5]\d$/;

function leerAjustes(): AjustesCopias | null {
  return leerAjuste<AjustesCopias>(CLAVE_AJUSTES);
}

export function sanearAjustes(
  crudo: Partial<AjustesCopias> | null | undefined,
): { ajustes: AjustesCopias; ignorados: string[] } {
  const actuales = leerAjustes();
  const saneo: AjustesCopias = { ...DEFECTO, ...(actuales ?? {}) };
  const ignorados: string[] = [];
  if (!crudo) return { ajustes: saneo, ignorados };

  if ("activada" in crudo) {
    if (typeof crudo.activada === "boolean") saneo.activada = crudo.activada;
    else ignorados.push("activada");
  }
  if ("frecuencia" in crudo) {
    const f = crudo.frecuencia;
    if (
      f === "6h" ||
      f === "12h" ||
      f === "diaria" ||
      f === "semanal" ||
      f === "nunca"
    ) {
      saneo.frecuencia = f;
    } else ignorados.push("frecuencia");
  }
  if ("hora" in crudo) {
    const h = crudo.hora;
    if (typeof h === "string" && HORA_VALIDA.test(h.trim()))
      saneo.hora = h.trim();
    else ignorados.push("hora");
  }
  if ("conservar" in crudo) {
    const n = Number(crudo.conservar);
    if (Number.isInteger(n) && n >= 1 && n <= 60) saneo.conservar = n;
    else ignorados.push("conservar");
  }
  return { ajustes: saneo, ignorados };
}

export function verAjustes(): AjustesCopias {
  return { ...DEFECTO, ...(leerAjustes() ?? {}) };
}

export function guardarAjustes(cambios: Partial<AjustesCopias>): {
  ajustes: AjustesCopias;
  ignorados: string[];
} {
  const { ajustes, ignorados } = sanearAjustes(cambios);
  escribirAjuste(CLAVE_AJUSTES, ajustes);
  return { ajustes, ignorados };
}

type Historial = {
  ultimaCorrectaISO: string | null;
  ultimoFallo: { motivo: string; reintentoISO: string } | null;
};

function leerHistorial(): Historial {
  return (
    leerAjuste<Historial>(CLAVE_HISTORIAL) ?? {
      ultimaCorrectaISO: null,
      ultimoFallo: null,
    }
  );
}

function escribirHistorial(h: Historial): void {
  escribirAjuste(CLAVE_HISTORIAL, h);
}

export function listaCopias(): {
  nombre: string;
  bytes: number;
  fechaISO: string;
}[] {
  try {
    const nombres = fs
      .readdirSync(respaldosDir())
      .filter((n) => /^copia-automatica-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(n))
      .sort()
      .reverse();
    return nombres.map((nombre) => ({
      nombre,
      bytes: fs.statSync(path.join(respaldosDir(), nombre)).size,
      fechaISO: fechaDeNombre(nombre),
    }));
  } catch {
    return [];
  }
}

function fechaDeNombre(nombre: string): string {
  const m = nombre.match(
    /^copia-automatica-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.zip$/,
  );
  if (!m) return new Date().toISOString();
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00`;
}

function nombrePara(despues: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `copia-automatica-${despues.getFullYear()}-${p(despues.getMonth() + 1)}-${p(despues.getDate())}-${p(despues.getHours())}${p(despues.getMinutes())}.zip`;
}

function instanteLocal(
  hora: number,
  minuto: number,
  ahora: number,
  zona: string,
): number {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ahora));
  const d: Record<string, string> = {};
  for (const p of partes) d[p.type] = p.value;
  const supuesto = Date.parse(
    `${d.year}-${d.month}-${d.day}T${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}:00Z`,
  );
  const ahoraLocal = Date.parse(
    `${d.year}-${d.month}-${d.day}T${d.hour}:${d.minute}:00Z`,
  );
  const offset = ahoraLocal - ahora;
  return supuesto - offset;
}

export function proximaCopia(ahora: number = Date.now()): number {
  const { hora, frecuencia } = verAjustes();
  if (frecuencia === "nunca") return Number.POSITIVE_INFINITY;
  const zona = leerZona();
  const [h, m] = hora.split(":").map(Number);
  const hoyLocal = instanteLocal(h, m, ahora, zona);
  if (hoyLocal > ahora) return hoyLocal;
  const pasos = frecuencia === "semanal" ? 7 : 1;
  return hoyLocal + pasos * 24 * 60 * 60 * 1000;
}

export function tocaCopia(ahora: number = Date.now()): boolean {
  const { activada } = verAjustes();
  if (!activada) return false;
  return proximaCopia(ahora) <= ahora;
}

export function tocaRecuperacion(ahora: number = Date.now()): boolean {
  const { activada, frecuencia } = verAjustes();
  if (!activada || frecuencia === "nunca") return false;
  const { ultimaCorrectaISO } = leerHistorial();
  if (!ultimaCorrectaISO) return true;
  const ultima = Date.parse(ultimaCorrectaISO);
  return ahora - ultima >= FRECUENCIAS[frecuencia] - 15 * 60 * 1000;
}

export type ResultadoCopia = {
  ok: boolean;
  archivo?: string;
  bytes?: number;
  motivo?: string;

  canciones?: number;
  cuentas?: number;
  eventos?: number;
};

export function hacerCopia(
  actor: string,
  opts: { automatica?: boolean } = {},
): Promise<ResultadoCopia> {
  return conCandadoPesado(() => hacerCopiaCuerpo(actor, opts));
}

async function hacerCopiaCuerpo(
  actor: string,
  opts: { automatica?: boolean },
): Promise<ResultadoCopia> {
  const automatica = opts.automatica ?? false;
  const ajustes = verAjustes();
  let intentos = 0;
  let ultimoMotivo = "";

  while (intentos < 3) {
    intentos++;
    try {
      fs.mkdirSync(respaldosDir(), { recursive: true });
      const libre = espacioLibre(respaldosDir());
      if (libre !== null && libre < 200 * 1024 * 1024) {
        throw new Error("El disco de las copias está casi lleno");
      }

      const zip = await construirRespaldo();

      const ahora = new Date();
      const nombre = nombrePara(ahora);
      const final = path.join(respaldosDir(), nombre);
      fs.writeFileSync(`${final}.tmp`, zip);
      fs.renameSync(`${final}.tmp`, final);

      const v = verificarZip(final);
      if (!v.ok) {
        fs.rmSync(final, { force: true });
        throw new Error(v.motivo ?? "La copia no se pudo comprobar");
      }

      registrarEvento(
        actor,
        automatica ? "Copia automática hecha" : "Copia hecha a mano",
        `${(zip.length / 1024 / 1024).toFixed(1)} MB con ${v.canciones} canciones y ${v.cuentas} cuentas`,
      );
      escribirHistorial({
        ultimaCorrectaISO: ahora.toISOString(),
        ultimoFallo: null,
      });

      const borradas = rotar(ajustes.conservar);
      if (borradas.length) {
        registrarEvento(
          ACTOR_SISTEMA,
          "Copias viejas quitadas",
          `${borradas.length} ${borradas.length === 1 ? "copia" : "copias"}: ${borradas.join(", ")}`,
        );
      }
      return {
        ok: true,
        archivo: nombre,
        bytes: zip.length,
        canciones: v.canciones,
        cuentas: v.cuentas,
        eventos: v.eventos,
      };
    } catch (error) {
      ultimoMotivo = error instanceof Error ? error.message : String(error);
      if (intentos < 3) {
        await new Promise((r) => setTimeout(r, 5_000 * intentos));
      }
    }
  }

  const reintento = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  try {
    registrarEvento(
      ACTOR_SISTEMA,
      "La copia automática no se pudo hacer",
      `${mensajeAmable(ultimoMotivo)}. Se volverá a intentar a las ${new Date(reintento).toISOString().slice(11, 16)} UTC.`,
    );
    escribirHistorial({
      ...leerHistorial(),
      ultimoFallo: {
        motivo: mensajeAmable(ultimoMotivo),
        reintentoISO: reintento,
      },
    });
  } catch {
    console.error(
      `⚠ Las copias automáticas fallaron: ${mensajeAmable(ultimoMotivo)}.`,
    );
  }
  return { ok: false, motivo: mensajeAmable(ultimoMotivo) };
}

function verificarZip(ruta: string): {
  ok: boolean;
  motivo?: string;
  canciones: number;
  cuentas: number;
  eventos: number;
} {
  const base = { canciones: 0, cuentas: 0, eventos: 0 };
  try {
    const bytes = fs.statSync(ruta).size;
    if (!bytes) return { ok: false, motivo: "La copia quedó vacía", ...base };
    const zip = unzipSync(new Uint8Array(fs.readFileSync(ruta)));
    const manifiesto = JSON.parse(strFromU8(zip["respaldo.json"]));
    if (!manifiesto?.formato)
      return {
        ok: false,
        motivo: "La copia no tiene su contenido completo",
        ...base,
      };
    const canciones =
      consultaUnica<{ n: number }>("SELECT COUNT(*) n FROM canciones")?.n ?? 0;
    const cuentas =
      consultaUnica<{ n: number }>("SELECT COUNT(*) n FROM cuentas")?.n ?? 0;
    const eventos =
      consultaUnica<{ n: number }>("SELECT COUNT(*) n FROM auditoria")?.n ?? 0;
    const biblioZip = JSON.parse(
      strFromU8(zip["biblioteca.json"]),
    ) as unknown[];
    if (biblioZip.length !== canciones) {
      return {
        ok: false,
        motivo: "La copia trae otra cantidad de canciones que la radio",
        canciones,
        cuentas,
        eventos,
      };
    }
    if (zip["base-radio.db"] && !zip["base-radio.db"].length) {
      return {
        ok: false,
        motivo: "La instantánea de la copia quedó vacía",
        canciones,
        cuentas,
        eventos,
      };
    }
    return { ok: true, canciones, cuentas, eventos };
  } catch (error) {
    return {
      ok: false,
      motivo: `La copia no se pudo comprobar (${mensajeAmable(error instanceof Error ? error.message : String(error))})`,
      ...base,
    };
  }
}

function rotar(conservar: number): string[] {
  const copias = listaCopias();
  const sobran = copias.slice(Math.max(1, conservar));
  for (const { nombre } of sobran) {
    try {
      fs.rmSync(path.join(respaldosDir(), nombre));
    } catch {}
  }
  return sobran.map((c) => c.nombre);
}

function espacioLibre(dir: string): number | null {
  try {
    const sf = (
      fs as unknown as {
        statfsSync?: (p: string) => { bavail: number; bsize: number };
      }
    ).statfsSync;
    if (sf) {
      const s = sf.call(fs, dir);
      return s.bavail * s.bsize;
    }
    return null;
  } catch {
    return null;
  }
}

function mensajeAmable(m: string): string {
  const mapa: [RegExp, string][] = [
    [/ENOSPC|no space|sin espacio|casi lleno/i, "no hay espacio en el disco"],
    [
      /EACCES|EPERM|permission|permiso|readonly/i,
      "la carpeta de copias no deja escribir",
    ],
    [/ENOTDIR|EISDIR/i, "la carpeta de copias no es una carpeta normal"],
    [/ENOTEMPTY|directorio/i, "la carpeta de copias no es una carpeta normal"],
    [/corrupt|dañad/i, "la copia salió dañada"],
  ];
  for (const [patron, amable] of mapa) {
    if (patron.test(m)) return amable;
  }
  return "algo no salió bien al guardar la copia";
}

export function estadoCopias() {
  const ajustes = verAjustes();
  const h = leerHistorial();
  return {
    ajustes,
    ultimaCorrectaISO: h.ultimaCorrectaISO,
    ultimoFallo: h.ultimoFallo,
    copias: listaCopias(),
  };
}

export function borrarCopia(actor: string, nombre: string): boolean {
  if (!/^copia-automatica-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(nombre))
    return false;
  try {
    fs.rmSync(path.join(respaldosDir(), nombre));
    registrarEvento(actor, "Copia borrada a mano", nombre);
    return true;
  } catch {
    return false;
  }
}

export function rutaCopia(nombre: string): string | null {
  if (!/^copia-automatica-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(nombre))
    return null;
  const ruta = path.join(respaldosDir(), nombre);
  return fs.existsSync(ruta) ? ruta : null;
}
