import { sesionCuenta, type CuentaPublica } from "./cuentas";
import {
  SUB_DUENO,
  SUB_ESPECTADOR_FIJO,
  espectadorFijoValido,
  firmarTokenSesion,
  hayCuentasActivas,
  marcaPinFijo,
  pinTemporalVigente,
  verificarTokenSesion,
} from "./llave-servidor";
import { tienePermiso, permisosDeCuenta, type Permiso } from "./permisos";

const NOMBRE_COOKIE = "fugatti-gestor";
const PREFIJO_BEARER = "Bearer ";
const VIDA_COOKIE_SEG = 60 * 60 * 24 * 30;

export function esHttps(req: Request): boolean {
  const proxy = process.env.TRUSTED_PROXY?.trim().toLowerCase();
  const reenviado = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proxy === "1" || proxy === "cloudflare") {
    return reenviado === "https";
  }

  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function cookieSesion(
  req: Request,
  token: string,
  maxAgeSeg: number = VIDA_COOKIE_SEG,
): string {
  if (esHttps(req)) {
    return `${NOMBRE_COOKIE}=${token}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAgeSeg}`;
  }
  return `${NOMBRE_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeg}`;
}

export function cookieBorrada(req: Request, particionada = true): string {
  if (esHttps(req)) {
    return `${NOMBRE_COOKIE}=; Path=/; HttpOnly; SameSite=None; Secure${particionada ? "; Partitioned" : ""}; Max-Age=0`;
  }
  return `${NOMBRE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function llavesDe(req: Request): string[] {
  const llaves: string[] = [];
  const crudas = req.headers.get("cookie") ?? "";
  for (const parte of crudas.split(";")) {
    const [nombre, ...resto] = parte.trim().split("=");
    if (nombre === NOMBRE_COOKIE && resto.join("="))
      llaves.push(resto.join("="));
  }
  const autorizacion = req.headers.get("authorization") ?? "";
  if (autorizacion.startsWith(PREFIJO_BEARER)) {
    const token = autorizacion.slice(PREFIJO_BEARER.length).trim();
    if (token) llaves.push(token);
  }
  return llaves;
}

export function sesionValidaConToken(req: Request): boolean {
  return quienEntra(req) !== null;
}

export function tokenDeSesion(): string {
  return firmarTokenSesion(SUB_DUENO, "dueno", undefined, marcaPinFijo());
}

export type QuienSesion =
  | { tipo: "pin"; nombre: string; rol: "dueno"; foto?: undefined }
  | {
      tipo: "cuenta";
      nombre: string;
      rol: string;
      foto?: string;
      cuenta: CuentaPublica;
    }
  | {
      tipo: "espectador";
      nombre: string;
      rol: "espectador";
      foto?: undefined;
      expiraISO: string;
    };

export function permisosDeSesion(quien: QuienSesion | null): Set<Permiso> {
  if (!quien) return new Set();
  if (quien.tipo === "pin") return permisosDeCuenta(quien.rol);
  if (quien.tipo === "espectador") return new Set();
  return permisosDeCuenta(quien.cuenta.rol, quien.cuenta.permisos);
}

export function quienEntra(req: Request): QuienSesion | null {
  for (const llave of llavesDe(req)) {
    const token = verificarTokenSesion(llave);
    if (!token) continue;

    if (token.rol === "espectador" && token.sub === SUB_ESPECTADOR_FIJO) {
      if (espectadorFijoValido(token.marca)) {
        return {
          tipo: "espectador",
          nombre: "Invitado (solo lectura)",
          rol: "espectador",
          expiraISO: new Date(token.exp).toISOString(),
        };
      }
      continue;
    }

    if (token.rol === "espectador") {
      const vigente = pinTemporalVigente(token.marca);
      if (vigente) {
        return {
          tipo: "espectador",
          nombre: "Invitado (solo lectura)",
          rol: "espectador",
          expiraISO: vigente.expiraISO,
        };
      }
      continue;
    }
    if (token.sub === SUB_DUENO && token.rol === "dueno") {
      if (token.marca === marcaPinFijo() && !hayCuentasActivas()) {
        return { tipo: "pin", nombre: "Dueño de la radio", rol: "dueno" };
      }
      continue;
    }
  }
  for (const llave of llavesDe(req)) {
    const cuenta = sesionCuenta(llave);
    if (cuenta) {
      return {
        tipo: "cuenta",
        nombre: cuenta.nombre,
        rol: cuenta.rol,
        foto: cuenta.foto,
        cuenta,
      };
    }
  }
  return null;
}

export function esDueno(req: Request): boolean {
  const quien = quienEntra(req);
  return !!quien && quien.rol === "dueno";
}

export function puedeEscribir(req: Request): boolean {
  const quien = quienEntra(req);
  return !!quien && quien.rol !== "espectador";
}

export function soloEscritura(req: Request): Response | null {
  const quien = quienEntra(req);
  if (!quien) {
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (quien.rol === "espectador") {
    return Response.json(
      {
        error:
          "El acceso temporal es de solo lectura: entra con tu cuenta para hacer cambios.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return null;
}

function textoPermiso(permiso: Permiso): string {
  switch (permiso) {
    case "musica":
      return "Eso lo maneja quien tiene a su cargo la música.";
    case "apariencia":
      return "Eso lo maneja quien tiene a su cargo la apariencia.";
    case "sitio":
      return "Eso lo maneja quien tiene a su cargo el sitio y el evento.";
    case "redes":
      return "Eso lo maneja quien tiene a su cargo las redes.";
    case "bitacora":
      return "Solo quien puede ver la bitácora la abre.";
    case "resumen":
      return "Solo quien puede ver el resumen lo abre.";
    case "copias":
      return "Las copias las maneja quien tiene a su cargo las copias.";
    case "cuentas":
      return "Las cuentas las gestiona quien tiene a su cargo las cuentas.";
    case "integraciones":
      return "Las integraciones las maneja el dueño.";
    case "acceso":
      return "El acceso de la radio lo maneja el dueño.";
    case "restaurar":
      return "Restaurar copias lo hace el dueño.";
  }
}

export function exigirPermiso(req: Request, permiso: Permiso): Response | null {
  const quien = quienEntra(req);
  if (!quien) {
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (quien.tipo === "cuenta") {
    const ok = tienePermiso(
      { rol: quien.cuenta.rol, permisos: quien.cuenta.permisos },
      permiso,
    );
    if (!ok) {
      return Response.json(
        { error: textoPermiso(permiso) },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    return null;
  }

  if (quien.tipo === "pin") return null;

  return Response.json(
    {
      error:
        "El acceso temporal es de solo lectura: entra con tu cuenta para hacer cambios.",
    },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

export { leerCuentaPorId } from "./cuentas";
