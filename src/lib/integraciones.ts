import crypto from "node:crypto";
import { leerAjuste, escribirAjuste } from "./db";
import { secretoSesiones } from "./llave-servidor";

export type SpotifyGuardado = {
  clientId: string;
  secretCifrado: string;
  creadoISO: string;
  creadoPor: string;
};

export type CredencialesSpotify = { clientId: string; clientSecret: string };

const CLAVE_CONFIG = "config";

function leerConfig(): Record<string, unknown> {
  return (leerAjuste<Record<string, unknown>>(CLAVE_CONFIG) ?? {}) as Record<
    string,
    unknown
  >;
}

function escribirConfig(config: Record<string, unknown>): void {
  escribirAjuste(CLAVE_CONFIG, config);
}

function llaveCifradoSpotify(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`${secretoSesiones().toString("hex")}:spotify`)
    .digest();
}

function cifrarSecret(texto: string): string {
  const iv = crypto.randomBytes(12);
  const cifrador = crypto.createCipheriv(
    "aes-256-gcm",
    llaveCifradoSpotify(),
    iv,
  );
  const datos = Buffer.concat([
    cifrador.update(texto, "utf8"),
    cifrador.final(),
  ]);
  const tag = cifrador.getAuthTag();
  return `v1.${Buffer.concat([iv, tag, datos]).toString("base64")}`;
}

function descifrarSecret(cifrado: string): string | null {
  if (!cifrado.startsWith("v1.")) return null;
  try {
    const crudo = Buffer.from(cifrado.slice(3), "base64");
    const iv = crudo.subarray(0, 12);
    const tag = crudo.subarray(12, 28);
    const datos = crudo.subarray(28);
    const descifrador = crypto.createDecipheriv(
      "aes-256-gcm",
      llaveCifradoSpotify(),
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

type SpotifyLeido = {
  clientId: string;
  secreto: string | null;
  creadoISO: string;
  creadoPor: string;
};

function spotifyEnConfig(): SpotifyGuardado | null {
  const crudo = leerConfig().spotify;
  if (!crudo || typeof crudo !== "object") return null;
  const s = crudo as Partial<SpotifyGuardado>;
  if (
    typeof s.clientId !== "string" ||
    !s.clientId ||
    typeof s.secretCifrado !== "string" ||
    !s.secretCifrado
  ) {
    return null;
  }
  return {
    clientId: s.clientId,
    secretCifrado: s.secretCifrado,
    creadoISO: typeof s.creadoISO === "string" ? s.creadoISO : "",
    creadoPor: typeof s.creadoPor === "string" ? s.creadoPor : "",
  };
}

export function spotifyGuardado(): SpotifyLeido | null {
  const s = spotifyEnConfig();
  if (!s) return null;
  return {
    clientId: s.clientId,
    secreto: descifrarSecret(s.secretCifrado),
    creadoISO: s.creadoISO,
    creadoPor: s.creadoPor,
  };
}

export function validarCredencialesSpotify(
  clientId: string,
  secreto: string,
): string | null {
  const id = clientId.trim();
  const secret = secreto.trim();
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) {
    return "El Client ID no parece de Spotify (20–80 caracteres, letras y números).";
  }
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(secret)) {
    return "El Client Secret no parece de Spotify (20–200 caracteres, sin espacios).";
  }
  return null;
}

export function guardarSpotify(opciones: {
  clientId: string;
  secreto: string;
  creadoPor: string;
}): SpotifyLeido {
  const error = validarCredencialesSpotify(opciones.clientId, opciones.secreto);
  if (error) throw new Error(error);

  const config = leerConfig();
  config.spotify = {
    clientId: opciones.clientId.trim(),
    secretCifrado: cifrarSecret(opciones.secreto.trim()),
    creadoISO: new Date().toISOString(),
    creadoPor: opciones.creadoPor.slice(0, 80),
  } satisfies SpotifyGuardado;
  escribirConfig(config);
  return spotifyGuardado()!;
}

export function quitarSpotify(): boolean {
  const config = leerConfig();
  if (!config.spotify) return false;
  delete config.spotify;
  escribirConfig(config);
  return true;
}

export function credencialesSpotify(): CredencialesSpotify | null {
  const guardado = spotifyGuardado();
  if (guardado?.secreto) {
    return { clientId: guardado.clientId, clientSecret: guardado.secreto };
  }
  const id = process.env.SPOTIFY_CLIENT_ID?.trim();
  const secret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (id && secret) return { clientId: id, clientSecret: secret };
  return null;
}

export async function probarConexionSpotify(
  credenciales: CredencialesSpotify,
): Promise<{ ok: boolean; detalle: string }> {
  try {
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: credenciales.clientId,
        client_secret: credenciales.clientSecret,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      return {
        ok: true,
        detalle: "Conexión correcta: Spotify aceptó las credenciales.",
      };
    }
    if (res.status === 401) {
      return {
        ok: false,
        detalle:
          "Spotify rechazó las credenciales: revisa el Client ID y el Client Secret.",
      };
    }
    return {
      ok: false,
      detalle: `Spotify respondió algo inesperado: prueba otra vez en un momento.`,
    };
  } catch (error) {
    const motivo =
      error instanceof Error && error.name === "TimeoutError"
        ? "Spotify no respondió a tiempo"
        : "No se pudo hablar con Spotify";
    return {
      ok: false,
      detalle: `${motivo}: revisa la conexión del servidor.`,
    };
  }
}

const pruebasPorIP = new Map<string, { n: number; desde: number }>();
const VENTANA_PRUEBA_MS = 60_000;
const MAX_PRUEBAS = 4;

export function pruebaPermitida(ip: string): boolean {
  const marca = pruebasPorIP.get(ip);
  if (!marca || Date.now() - marca.desde > VENTANA_PRUEBA_MS) {
    pruebasPorIP.set(ip, { n: 1, desde: Date.now() });
    return true;
  }
  marca.n += 1;
  return marca.n <= MAX_PRUEBAS;
}

export function vistaSpotifyPanel(): {
  configurado: boolean;
  clientId?: string;
  secretoEnmascarado?: string;
  legible?: boolean;
  creadoISO?: string;
  creadoPor?: string;
  usandoEntorno: boolean;
} {
  const guardado = spotifyGuardado();
  const activas = credencialesSpotify();
  if (!guardado) {
    return { configurado: false, usandoEntorno: !!activas };
  }
  return {
    configurado: true,
    clientId: guardado.clientId,
    secretoEnmascarado: guardado.secreto
      ? `••••${guardado.secreto.slice(-4)}`
      : "••••",
    legible: guardado.secreto !== null,
    creadoISO: guardado.creadoISO,
    creadoPor: guardado.creadoPor,
    usandoEntorno: false,
  };
}
