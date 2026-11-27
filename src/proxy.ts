import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ipCliente } from "@/lib/ip-cliente";

const NOMBRE_COOKIE = "fugatti-gestor";
const PREFIJO_BEARER = "Bearer ";
const ARCHIVO_LLAVE = "media/llave.json";

const CABECERAS_PUERTA = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};

const VENTANA_MS = 60_000;

const contadores = new Map<string, { n: number; desde: number }>();

const MAX_CONTADORES = 4096;

function numeroDeEntorno(nombre: string, defecto: number): number {
  const crudo = Number.parseInt(process.env[nombre] ?? "", 10);
  return Number.isFinite(crudo) && crudo > 0 ? crudo : defecto;
}

function limpiarVencidos(): void {
  const ya = Date.now();
  for (const [clave, marca] of contadores) {
    if (ya - marca.desde > VENTANA_MS) contadores.delete(clave);
  }
}

function cupoDisponible(clave: string, maximo: number): number | null {
  const ya = Date.now();
  const marca = contadores.get(clave);

  if (!marca || ya - marca.desde > VENTANA_MS) {
    if (contadores.size > MAX_CONTADORES) limpiarVencidos();
    contadores.set(clave, { n: 1, desde: ya });
    return null;
  }

  marca.n += 1;
  if (marca.n <= maximo) return null;
  return Math.max(1, Math.ceil((marca.desde + VENTANA_MS - ya) / 1000));
}

function origenDeConfianza(req: NextRequest): boolean {
  const metodo = req.method.toUpperCase();
  if (metodo === "GET" || metodo === "HEAD" || metodo === "OPTIONS") {
    return true;
  }

  const origen = req.headers.get("origin");
  if (origen) {
    const propios = (process.env.ORIGENES_PROPIOS ?? "")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean);
    try {
      const o = new URL(origen).origin;
      if (propios.includes(o)) return true;
      const host =
        req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      return !!host && (o === `https://${host}` || o === `http://${host}`);
    } catch {
      return false;
    }
  }

  const sitio = req.headers.get("sec-fetch-site");
  if (sitio) {
    return sitio === "same-origin" || sitio === "same-site" || sitio === "none";
  }
  return true;
}

function rechazoOrigen(): NextResponse {
  return NextResponse.json(
    {
      error:
        "Petición rechazada: las modificaciones solo se hacen desde la propia radio.",
    },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

const RUTAS_CALADAS = [
  "/api/biblioteca/audio/",
  "/api/biblioteca/portada/",
  "/api/biblioteca/albumes/portada/",
  "/api/biblioteca/cuenta-foto/",
];

function refererPermitido(req: NextRequest): boolean {
  const referer = req.headers.get("referer");

  if (!referer) return true;

  let origen: string;
  try {
    origen = new URL(referer).origin;
  } catch {
    return false;
  }

  const propios = (process.env.ORIGENES_PROPIOS ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (propios.length) {
    return propios.includes(origen);
  }

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  return origen === `https://${host}` || origen === `http://${host}`;
}

let cacheSecretos: {
  secreto: Uint8Array<ArrayBuffer>;
  secretoCuentas: Uint8Array<ArrayBuffer>;
} | null = null;
let cacheLeido = false;

async function leerSecretos(forzar = false): Promise<typeof cacheSecretos> {
  if (cacheLeido && !forzar) return cacheSecretos;
  cacheLeido = true;
  cacheSecretos = null;
  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const datos = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), ARCHIVO_LLAVE), "utf8"),
    ) as { secreto?: string; secretoCuentas?: string };
    const desdeHex = (hex: string | undefined) => {
      if (!hex || !/^[0-9a-f]{64}$/.test(hex)) return null;
      const bytes = new Uint8Array(32);
      for (let i = 0; i < 32; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      }
      return bytes as Uint8Array<ArrayBuffer>;
    };
    const secreto = desdeHex(datos?.secreto);
    const secretoCuentas = desdeHex(datos?.secretoCuentas);
    if (secreto && secretoCuentas) {
      cacheSecretos = { secreto, secretoCuentas };
    } else if (secreto) {
      cacheSecretos = { secreto, secretoCuentas: secreto };
    }
  } catch {}
  return cacheSecretos;
}

function bytesDeB64url(texto: string): Uint8Array<ArrayBuffer> {
  const b64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="));
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

type TokenValidado = { exp: number; rol?: string } | null;

async function tokenFirmadoValido(token: string): Promise<TokenValidado> {
  const partes = token.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") return null;
  try {
    const cuadra = async (
      secreto: Uint8Array<ArrayBuffer>,
    ): Promise<TokenValidado> => {
      const llave = await crypto.subtle.importKey(
        "raw",
        secreto,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      const firma = bytesDeB64url(partes[2]);
      const datos = new TextEncoder().encode(`v1.${partes[1]}`);
      if (!(await crypto.subtle.verify("HMAC", llave, firma, datos)))
        return null;
      const payload = JSON.parse(
        new TextDecoder().decode(bytesDeB64url(partes[1])),
      ) as { exp?: number; rol?: string };
      if (typeof payload.exp !== "number" || Date.now() >= payload.exp)
        return null;
      return {
        exp: payload.exp,
        rol: typeof payload.rol === "string" ? payload.rol : undefined,
      };
    };
    const secretos = await leerSecretos();
    if (secretos) {
      const porSecreto = await cuadra(secretos.secreto);
      if (porSecreto) return porSecreto;
      const porCuentas = await cuadra(secretos.secretoCuentas);
      if (porCuentas) return porCuentas;
    }

    const frescos = await leerSecretos(true);
    if (!frescos) return null;
    return (
      (await cuadra(frescos.secreto)) ?? (await cuadra(frescos.secretoCuentas))
    );
  } catch {
    return null;
  }
}

async function tieneLlave(req: NextRequest): Promise<TokenValidado> {
  const cookie = req.cookies.get(NOMBRE_COOKIE)?.value ?? "";
  if (cookie.startsWith("v1.")) {
    const valido = await tokenFirmadoValido(cookie);
    if (valido) return valido;
  }
  const autorizacion = req.headers.get("authorization") ?? "";
  if (autorizacion.startsWith(PREFIJO_BEARER)) {
    const token = autorizacion.slice(PREFIJO_BEARER.length).trim();
    if (token.startsWith("v1.")) {
      const valido = await tokenFirmadoValido(token);
      if (valido) return valido;
    }
  }
  return null;
}

function esPublicoDeLaRadio(ruta: string): boolean {
  return (
    ruta.startsWith("/api/biblioteca/sesion") ||
    ruta.startsWith("/api/biblioteca/audio/") ||
    ruta.startsWith("/api/biblioteca/portada/") ||
    ruta.startsWith("/api/biblioteca/albumes/portada/") ||
    ruta.startsWith("/api/biblioteca/cuenta-foto/")
  );
}

function conCandado(res: NextResponse): NextResponse {
  if (process.env.BLOQUEAR_IFRAMES !== "1") return res;
  const extra = (process.env.FRAME_ANCESTORS_EXTRA ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set(
    "Content-Security-Policy",
    ["frame-ancestors 'self'", ...extra].join(" "),
  );
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    (pathname.startsWith("/api/biblioteca/") ||
      pathname === "/api/radio/senal") &&
    !origenDeConfianza(req)
  ) {
    return rechazoOrigen();
  }

  if (
    process.env.BLOQUEAR_HOTLINK === "1" &&
    req.method === "GET" &&
    RUTAS_CALADAS.some((ruta) => pathname.startsWith(ruta)) &&
    !refererPermitido(req)
  ) {
    return NextResponse.json(
      { error: "Este contenido solo suena desde la radio." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (pathname.startsWith("/api/")) {
    const clase =
      req.method === "GET" || req.method === "HEAD" ? "lectura" : "cambio";
    const maximo =
      clase === "lectura"
        ? numeroDeEntorno("LIMITE_GET_MIN", 900)
        : numeroDeEntorno("LIMITE_POST_MIN", 60);
    const espera = cupoDisponible(`${ipCliente(req)}:${clase}`, maximo);
    if (espera !== null) {
      return NextResponse.json(
        { error: "Demasiadas peticiones: vamos con calma." },
        {
          status: 429,
          headers: {
            "Retry-After": String(espera),
            "Cache-Control": "no-store",
          },
        },
      );
    }
  }

  if (esPublicoDeLaRadio(pathname)) return conCandado(NextResponse.next());

  if (
    pathname === "/gestor" ||
    pathname.startsWith("/gestor/") ||
    pathname === "/acceso" ||
    pathname.startsWith("/acceso/")
  ) {
    return conCandado(NextResponse.next({ headers: CABECERAS_PUERTA }));
  }

  if (pathname.startsWith("/api/biblioteca/")) {
    const llave = await tieneLlave(req);
    if (llave) {
      if (
        llave.rol === "espectador" &&
        req.method !== "GET" &&
        req.method !== "HEAD" &&
        req.method !== "OPTIONS"
      ) {
        return NextResponse.json(
          {
            error:
              "El acceso temporal es de solo lectura: entra con tu cuenta para hacer cambios.",
          },
          { status: 403, headers: { "Cache-Control": "no-store" } },
        );
      }
      return conCandado(
        NextResponse.next({ headers: { "X-Robots-Tag": "noindex, nofollow" } }),
      );
    }
    if (cacheSecretos === null && !cacheLeido) {
      await leerSecretos();
      if (cacheSecretos === null) return conCandado(NextResponse.next());
    }
    if (cacheSecretos === null) return conCandado(NextResponse.next());
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401 },
    );
  }

  if (pathname === "/api/radio/senal" && req.method === "POST") {
    const llave = await tieneLlave(req);
    if (llave && llave.rol === "espectador") {
      return NextResponse.json(
        {
          error:
            "El acceso temporal es de solo lectura: entra con tu cuenta para manejar la señal.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  return conCandado(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
