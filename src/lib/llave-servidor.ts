import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ipCliente } from "./ip-cliente";
import { consultaTodas, leerAjuste, escribirAjuste } from "./db";

const ARCHIVO_LLAVE = path.join(process.cwd(), "media", "llave.json");

export const VIDA_SESION_MS = 30 * 24 * 60 * 60 * 1000;

export function horasEspectadorFijo(): number {
  const crudo = Number(process.env.ESPECTADOR_HORAS);
  if (!Number.isFinite(crudo) || crudo < 1) return 24;
  return Math.min(crudo, 720);
}

export const SUB_DUENO = "dueno-pin";
export const SUB_ESPECTADOR = "espectador-pin";
export const SUB_ESPECTADOR_FIJO = "espectador-fijo";

let cacheSecreto: Buffer | null = null;
let cacheSecretoCuentas: Buffer | null = null;

export function secretoSesiones(): Buffer {
  if (cacheSecreto) return cacheSecreto;
  try {
    const datos = JSON.parse(fs.readFileSync(ARCHIVO_LLAVE, "utf8")) as {
      secreto?: string;
    };
    if (datos?.secreto && /^[0-9a-f]{64}$/.test(datos.secreto)) {
      cacheSecreto = Buffer.from(datos.secreto, "hex");
      return cacheSecreto;
    }
  } catch {}
  const secreto = crypto.randomBytes(32);
  try {
    fs.mkdirSync(path.dirname(ARCHIVO_LLAVE), { recursive: true });
    fs.writeFileSync(
      ARCHIVO_LLAVE,
      JSON.stringify(
        {
          secreto: secreto.toString("hex"),
          creadoISO: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    );
  } catch {}
  cacheSecreto = secreto;
  return secreto;
}

export function secretoCuentasSesiones(): Buffer {
  if (cacheSecretoCuentas) return cacheSecretoCuentas;
  let guardado: string | undefined;
  try {
    const datos = JSON.parse(fs.readFileSync(ARCHIVO_LLAVE, "utf8")) as {
      secretoCuentas?: string;
    };
    if (datos?.secretoCuentas && /^[0-9a-f]{64}$/.test(datos.secretoCuentas)) {
      guardado = datos.secretoCuentas;
    }
  } catch {}
  if (!guardado) {
    const general = secretoSesiones().toString("hex");
    let actual: Record<string, unknown> = {};
    try {
      actual = JSON.parse(fs.readFileSync(ARCHIVO_LLAVE, "utf8")) as Record<
        string,
        unknown
      >;
    } catch {}
    actual.secretoCuentas = general;
    try {
      fs.mkdirSync(path.dirname(ARCHIVO_LLAVE), { recursive: true });
      fs.writeFileSync(ARCHIVO_LLAVE, JSON.stringify(actual, null, 2), "utf8");
    } catch {}
    cacheSecretoCuentas = Buffer.from(general, "hex");
    return cacheSecretoCuentas;
  }
  cacheSecretoCuentas = Buffer.from(guardado, "hex");
  return cacheSecretoCuentas;
}

export type SesionToken = {
  sub: string;
  rol: "dueno" | "colaborador" | "espectador";
  exp: number;
  marca?: number;
};

function b64url(texto: string): string {
  return Buffer.from(texto, "utf8").toString("base64url");
}

function desdeB64url(texto: string): string {
  return Buffer.from(texto, "base64url").toString("utf8");
}

export function firmarTokenSesion(
  sub: string,
  rol: "dueno" | "colaborador",
  secreto: Buffer = secretoSesiones(),
  marca?: number,
): string {
  const payload = b64url(
    JSON.stringify({
      sub,
      rol,
      exp: Date.now() + VIDA_SESION_MS,
      ...(marca !== undefined ? { marca } : {}),
    }),
  );
  const firma = crypto
    .createHmac("sha256", secreto)
    .update(`v1.${payload}`)
    .digest("base64url");
  return `v1.${payload}.${firma}`;
}

export function firmarTokenEspectador(marca: number, expiraMs: number): string {
  const exp = Math.min(Date.now() + VIDA_SESION_MS, expiraMs);
  const payload = b64url(
    JSON.stringify({ sub: SUB_ESPECTADOR, rol: "espectador", exp, marca }),
  );
  const firma = crypto
    .createHmac("sha256", secretoSesiones())
    .update(`v1.${payload}`)
    .digest("base64url");
  return `v1.${payload}.${firma}`;
}

export function firmarTokenEspectadorFijo(
  marca: number,
  expiraMs: number,
): string {
  const payload = b64url(
    JSON.stringify({
      sub: SUB_ESPECTADOR_FIJO,
      rol: "espectador",
      exp: expiraMs,
      marca,
    }),
  );
  const firma = crypto
    .createHmac("sha256", secretoSesiones())
    .update(`v1.${payload}`)
    .digest("base64url");
  return `v1.${payload}.${firma}`;
}

export function verificarTokenSesion(
  token: string,
  secreto: Buffer = secretoSesiones(),
): SesionToken | null {
  const partes = token.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") return null;
  const esperada = crypto
    .createHmac("sha256", secreto)
    .update(`v1.${partes[1]}`)
    .digest("base64url");
  const a = Buffer.from(partes[2]);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const datos = JSON.parse(desdeB64url(partes[1])) as Partial<SesionToken>;
    if (!datos.sub || !datos.rol || typeof datos.exp !== "number") return null;
    if (
      datos.rol !== "dueno" &&
      datos.rol !== "colaborador" &&
      datos.rol !== "espectador"
    ) {
      return null;
    }
    if (Date.now() > datos.exp) return null;
    return {
      sub: datos.sub,
      rol: datos.rol,
      exp: datos.exp,
      marca: typeof datos.marca === "number" ? datos.marca : undefined,
    };
  } catch {
    return null;
  }
}

export type PinTemporalGuardado = {
  cifrado: string;
  sal: string;
  hash: string;
  creadoISO: string;
  expiraISO: string;
  creadoPor: string;
};

const CLAVE_CONFIG = "config";

function leerConfig(): Record<string, unknown> {
  return (
    (leerAjuste<Record<string, unknown>>(CLAVE_CONFIG) as Record<
      string,
      unknown
    >) ?? {}
  );
}

function escribirConfig(config: Record<string, unknown>): void {
  escribirAjuste(CLAVE_CONFIG, config);
}

function leerPinTemporal(): PinTemporalGuardado | null {
  const crudo = leerConfig().pinTemporal;
  if (!crudo || typeof crudo !== "object") return null;
  const p = crudo as Partial<PinTemporalGuardado>;
  if (
    !p.cifrado ||
    !p.sal ||
    !p.hash ||
    !p.creadoISO ||
    !p.expiraISO ||
    typeof p.creadoPor !== "string"
  ) {
    return null;
  }
  return {
    cifrado: p.cifrado,
    sal: p.sal,
    hash: p.hash,
    creadoISO: p.creadoISO,
    expiraISO: p.expiraISO,
    creadoPor: p.creadoPor,
  };
}

export function pinTemporalVigente(
  marca?: number,
): {
  marca: number;
  expiraISO: string;
  creadoISO: string;
  creadoPor: string;
} | null {
  const p = leerPinTemporal();
  if (!p) return null;
  const expiraMs = Date.parse(p.expiraISO);
  const marcaActual = Date.parse(p.creadoISO);
  if (!Number.isFinite(expiraMs) || !Number.isFinite(marcaActual)) return null;
  if (Date.now() >= expiraMs) return null;
  if (marca !== undefined && marca !== marcaActual) return null;
  return {
    marca: marcaActual,
    expiraISO: p.expiraISO,
    creadoISO: p.creadoISO,
    creadoPor: p.creadoPor,
  };
}

function hashPin(pin: string, sal: string): string {
  return crypto.scryptSync(pin, sal, 64).toString("hex");
}

export function pinTemporalCorrecto(pin: string): boolean {
  const p = leerPinTemporal();
  if (!p || !pinTemporalVigente()) return false;
  const hash = Buffer.from(hashPin(pin, p.sal));
  const esperado = Buffer.from(p.hash);
  return (
    hash.length === esperado.length && crypto.timingSafeEqual(hash, esperado)
  );
}

function llaveCifradoPin(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`${secretoSesiones().toString("hex")}:pin-temporal`)
    .digest();
}

function cifrarTexto(texto: string): string {
  const iv = crypto.randomBytes(12);
  const cifrador = crypto.createCipheriv("aes-256-gcm", llaveCifradoPin(), iv);
  const datos = Buffer.concat([
    cifrador.update(texto, "utf8"),
    cifrador.final(),
  ]);
  const tag = cifrador.getAuthTag();
  return `v1.${Buffer.concat([iv, tag, datos]).toString("base64")}`;
}

function descifrarTexto(cifrado: string): string | null {
  if (!cifrado.startsWith("v1.")) return null;
  try {
    const crudo = Buffer.from(cifrado.slice(3), "base64");
    const iv = crudo.subarray(0, 12);
    const tag = crudo.subarray(12, 28);
    const datos = crudo.subarray(28);
    const descifrador = crypto.createDecipheriv(
      "aes-256-gcm",
      llaveCifradoPin(),
      iv,
    );
    descifrador.setAuthTag(tag);
    const texto = Buffer.concat([
      descifrador.update(datos),
      descifrador.final(),
    ]);
    return texto.toString("utf8");
  } catch {
    return null;
  }
}

export function codigoPinTemporal(): string | null {
  const p = leerPinTemporal();
  if (!p) return null;
  return descifrarTexto(p.cifrado);
}

const ALFABETO_PIN = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function pinAlAzar(largo = 6): string {
  const bytes = crypto.randomBytes(largo);
  let out = "";
  for (let i = 0; i < largo; i++)
    out += ALFABETO_PIN[bytes[i] % ALFABETO_PIN.length];
  return out;
}

export function generarPinTemporal(opciones: {
  horas: number;
  codigo?: string;
  creadoPor: string;
}): { codigo: string; expiraISO: string; creadoISO: string } {
  const horas = Number(opciones.horas);
  if (!Number.isFinite(horas) || horas < 0.25 || horas > 24 * 30) {
    throw new Error("La duración va de 15 minutos a 30 días");
  }

  const propuesto = (opciones.codigo ?? "").trim().toUpperCase();
  const codigo =
    propuesto.length >= 4 &&
    propuesto.length <= 12 &&
    /^[A-Z0-9]+$/.test(propuesto)
      ? propuesto
      : pinAlAzar();

  const ahora = Date.now();
  const guardado: PinTemporalGuardado = {
    cifrado: cifrarTexto(codigo),
    sal: crypto.randomBytes(16).toString("hex"),
    hash: "",
    creadoISO: new Date(ahora).toISOString(),
    expiraISO: new Date(ahora + horas * 3_600_000).toISOString(),
    creadoPor: opciones.creadoPor.slice(0, 80),
  };
  guardado.hash = hashPin(codigo, guardado.sal);

  const config = leerConfig();
  config.pinTemporal = guardado;
  escribirConfig(config);
  return {
    codigo,
    expiraISO: guardado.expiraISO,
    creadoISO: guardado.creadoISO,
  };
}

export function quitarPinTemporal(): boolean {
  const config = leerConfig();
  if (!config.pinTemporal) return false;
  delete config.pinTemporal;
  escribirConfig(config);
  return true;
}

function textosIguales(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    crypto.timingSafeEqual(
      crypto.createHash("sha256").update(ba).digest(),
      crypto.createHash("sha256").update(ba).digest(),
    );
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

export function pinEsCorrecto(pin: string): boolean {
  if (leerConfig().pinDesactivado === true) return false;
  const guardado = leerConfig().pin as
    | { sal?: string; hash?: string }
    | undefined;
  if (guardado?.sal && guardado?.hash) {
    const hash = Buffer.from(hashPin(pin, guardado.sal));
    const esperado = Buffer.from(guardado.hash);
    return (
      hash.length === esperado.length && crypto.timingSafeEqual(hash, esperado)
    );
  }
  const entorno = process.env.GESTOR_PIN?.trim();
  if (entorno) return textosIguales(pin, entorno);
  if (process.env.NODE_ENV !== "production") {
    return textosIguales(pin, "fugatti2026");
  }
  return false;
}

export function pinEstaDesactivado(): boolean {
  return leerConfig().pinDesactivado === true;
}

export function hayCuentasActivas(): boolean {
  try {
    const filas = consultaTodas<{ datos: string }>("SELECT datos FROM cuentas");
    return filas.some((fila) => {
      try {
        const c = JSON.parse(fila.datos) as { id?: string; activo?: boolean };
        return !!c && !!c.id && c.activo !== false;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function cuentasDuenoActivas(): number {
  try {
    const filas = consultaTodas<{ datos: string }>("SELECT datos FROM cuentas");
    return filas.filter((fila) => {
      try {
        const c = JSON.parse(fila.datos) as {
          id?: string;
          rol?: string;
          activo?: boolean;
        };
        return !!c && !!c.id && c.rol === "dueno" && c.activo !== false;
      } catch {
        return false;
      }
    }).length;
  } catch {
    return 0;
  }
}

export function accesoDuenoDeRescate(pin: string): boolean {
  return !hayCuentasActivas() && pinEsCorrecto(pin);
}

export function pinLecturaFijadoPorEntorno(): boolean {
  return process.env.PIN_LECTURA !== undefined;
}

export function pinLecturaEfectivo(): boolean {
  const delEntorno = process.env.PIN_LECTURA?.trim();
  if (delEntorno !== undefined && delEntorno !== "") return delEntorno === "1";
  return leerConfig().pinLectura === true;
}

export function lecturaPinHabilitada(): boolean {
  if (!hayCuentasActivas()) return false;
  if (pinEstaDesactivado()) return false;
  return pinLecturaEfectivo();
}

export function fijarPinLectura(activar: boolean): void {
  const config = leerConfig();
  if (activar) config.pinLectura = true;
  else delete config.pinLectura;
  avanzarEpoca(config);
  escribirConfig(config);
}

function avanzarEpoca(config: Record<string, unknown>): void {
  config.epocaPin =
    (typeof config.epocaPin === "number" ? config.epocaPin : 0) + 1;
}

export function marcaPinFijo(): number {
  const config = leerConfig();
  const guardado = config.pin as { hash?: string } | undefined;
  const materiales = [
    guardado?.hash ?? "",
    config.pinDesactivado === true ? "desactivado" : "",
    pinLecturaEfectivo() ? "lectura" : "",
    process.env.GESTOR_PIN?.trim() ?? "",
    process.env.NODE_ENV !== "production" ? "fugatti2026" : "",
    String(config.epocaPin ?? 0),
  ].join("|");
  return crypto
    .createHash("sha256")
    .update(`pin-fijo:${materiales}`)
    .digest()
    .readUInt32BE(0);
}

export function espectadorFijoValido(marca: number | undefined): boolean {
  return (
    typeof marca === "number" &&
    marca === marcaPinFijo() &&
    lecturaPinHabilitada()
  );
}

export function loginPinDisponible(): boolean {
  if (pinTemporalVigente() !== null) return true;
  if (lecturaPinHabilitada()) return true;

  return !hayCuentasActivas() && !pinEstaDesactivado() && pinFijoConfigurado();
}

export function pinPersonalizado(): boolean {
  const guardado = leerConfig().pin as
    | { sal?: string; hash?: string }
    | undefined;
  return !!(guardado?.sal && guardado?.hash);
}

export function pinDelEntorno(): boolean {
  return !!process.env.GESTOR_PIN?.trim();
}

export function pinFijoConfigurado(): boolean {
  return (
    pinPersonalizado() ||
    pinDelEntorno() ||
    process.env.NODE_ENV !== "production"
  );
}

export function pinInicialSinCambiar(): boolean {
  if (pinEstaDesactivado()) return false;

  if (leerConfig().pinSembrado === true) return true;
  if (pinPersonalizado()) return false;

  return pinDelEntorno() || process.env.NODE_ENV !== "production";
}

export function cambiarPinRescate(nuevo: string): void {
  const limpio = nuevo.trim();
  if (limpio.length < 4 || limpio.length > 32 || /\s/.test(limpio)) {
    throw new Error("El nuevo PIN lleva de 4 a 32 caracteres, sin espacios.");
  }
  const config = leerConfig();
  const pin = { sal: crypto.randomBytes(16).toString("hex"), hash: "" };
  pin.hash = hashPin(limpio, pin.sal);
  config.pin = pin;
  delete config.pinDesactivado;

  delete config.pinSembrado;
  avanzarEpoca(config);
  escribirConfig(config);
}

export function escribirPinSembrado(valor: boolean): void {
  const config = leerConfig();
  if (valor) config.pinSembrado = true;
  else delete config.pinSembrado;
  escribirConfig(config);
}

export function desactivarPinRescate(): void {
  const config = leerConfig();
  delete config.pin;
  config.pinDesactivado = true;
  avanzarEpoca(config);
  escribirConfig(config);
}

const intentosLogin = new Map<string, { n: number; desde: number }>();
const VENTANA_MS = 5 * 60 * 1000;
const MAX_INTENTOS = 8;

export function ipDe(req: Request): string {
  return ipCliente(req);
}

export function loginPermitido(ip: string): boolean {
  const marca = intentosLogin.get(ip);
  if (!marca) return true;
  if (Date.now() - marca.desde > VENTANA_MS) {
    intentosLogin.delete(ip);
    return true;
  }
  return marca.n < MAX_INTENTOS;
}

export function registrarIntentoFallido(ip: string): void {
  const marca = intentosLogin.get(ip);
  if (!marca || Date.now() - marca.desde > VENTANA_MS) {
    intentosLogin.set(ip, { n: 1, desde: Date.now() });
    return;
  }
  marca.n += 1;
}

export function limpiarIntentos(ip: string): void {
  intentosLogin.delete(ip);
}
