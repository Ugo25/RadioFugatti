import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  firmarTokenSesion,
  pinEstaDesactivado,
  secretoCuentasSesiones,
  verificarTokenSesion,
} from "./llave-servidor";
import { permisoValido } from "./permisos";
import { esImagenValida, motivoRechazoImagen, nombreServidor } from "./subidas";
import { consultaTodas, ejecutar, conexion } from "./db";

export const DIR_FOTOS_CUENTAS = path.join(process.cwd(), "media", "cuentas");

export type Rol = "dueno" | "colaborador";

export type RolGuardable =
  | Rol
  | "administrador"
  | "musica"
  | "contenido"
  | "lectura";

export function rolGuardableValido(rol: string): rol is RolGuardable {
  return (
    rol === "dueno" ||
    rol === "colaborador" ||
    rol === "administrador" ||
    rol === "musica" ||
    rol === "contenido" ||
    rol === "lectura"
  );
}

type CuentaInterna = {
  id: string;
  nombre: string;
  correo?: string;
  usuario?: string;
  foto?: string;
  rol: RolGuardable;

  permisos?: string[] | null;
  activo: boolean;
  creadoISO: string;
  ultimaEntradaISO?: string;
  sal: string;
  hash: string;
};

export type CuentaPublica = {
  id: string;
  nombre: string;
  correo?: string;
  usuario?: string;
  foto?: string;
  rol: RolGuardable;
  permisos?: string[] | null;
  activo: boolean;
  creadoISO: string;
  ultimaEntradaISO?: string;
};

function secretoCuentas(): Buffer {
  return secretoCuentasSesiones();
}

function hashContrasena(contrasena: string, sal: string): string {
  return crypto.scryptSync(contrasena, sal, 64).toString("hex");
}

function nuevaCredencial(contrasena: string): { sal: string; hash: string } {
  const sal = crypto.randomBytes(16).toString("hex");
  return { sal, hash: hashContrasena(contrasena, sal) };
}

type FilaCuenta = {
  id: string;
  datos: string;
};

function filaACuenta(fila: FilaCuenta): CuentaInterna | null {
  try {
    const cuenta = JSON.parse(fila.datos) as CuentaInterna;
    return cuenta && cuenta.id === fila.id ? cuenta : null;
  } catch {
    return null;
  }
}

function leer(): CuentaInterna[] {
  return consultaTodas<FilaCuenta>("SELECT id, datos FROM cuentas")
    .map(filaACuenta)
    .filter((c): c is CuentaInterna => c !== null);
}

function escribir(lista: CuentaInterna[]): void {
  conexion();
  ejecutar("BEGIN IMMEDIATE");
  try {
    ejecutar("DELETE FROM cuentas");
    const stmt = conexion().prepare(
      "INSERT INTO cuentas (id, datos) VALUES (?, ?)",
    );
    for (const cuenta of lista) {
      if (!cuenta || !cuenta.id || typeof cuenta.nombre !== "string") continue;
      stmt.run(cuenta.id, JSON.stringify(cuenta));
    }
    ejecutar("COMMIT");
  } catch (error) {
    ejecutar("ROLLBACK");
    throw error;
  }
}

function publica(c: CuentaInterna): CuentaPublica {
  return {
    id: c.id,
    nombre: c.nombre,
    correo: c.correo,
    usuario: c.usuario,
    foto: c.foto,
    rol: c.rol,
    permisos: c.permisos ?? null,
    activo: c.activo,
    creadoISO: c.creadoISO,
    ultimaEntradaISO: c.ultimaEntradaISO,
  };
}

export function firmarSesionCuenta(cuenta: CuentaInterna): string {
  return firmarTokenSesion(cuenta.id, "colaborador", secretoCuentas());
}

export function firmaValida(token: string): { sub: string } | null {
  const datos = verificarTokenSesion(token, secretoCuentas());
  if (!datos) return null;

  if (datos.rol === "espectador") return null;

  return { sub: datos.sub };
}

export function sesionCuenta(token: string): CuentaPublica | null {
  const datos = firmaValida(token);
  if (!datos) return null;
  const cuenta = leer().find((c) => c.id === datos.sub);
  if (!cuenta || !cuenta.activo) return null;
  return publica(cuenta);
}

export function leerCuentaPorId(id: string): CuentaPublica | null {
  const cuenta = leer().find((c) => c.id === id);
  return cuenta ? publica(cuenta) : null;
}

function contrasenaCorrecta(
  cuenta: CuentaInterna,
  contrasena: string,
): boolean {
  const hash = hashContrasena(contrasena, cuenta.sal);
  const a = Buffer.from(hash);
  const b = Buffer.from(cuenta.hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function entrarConCuenta(
  identidad: string,
  contrasena: string,
): { cuenta: CuentaPublica; token: string } | null {
  const limpia = identidad.trim().toLowerCase();
  if (!limpia || !contrasena) return null;
  const cuenta = leer().find(
    (c) =>
      (c.correo && c.correo.toLowerCase() === limpia) ||
      (c.usuario && c.usuario.toLowerCase() === limpia),
  );
  if (!cuenta || !cuenta.activo) return null;
  if (!contrasenaCorrecta(cuenta, contrasena)) return null;
  cuenta.ultimaEntradaISO = new Date().toISOString();
  escribir(leer().map((c) => (c.id === cuenta.id ? cuenta : c)));
  return { cuenta: publica(cuenta), token: firmarSesionCuenta(cuenta) };
}

export type DatosCuenta = {
  nombre: string;
  correo?: string;
  usuario?: string;
  contrasena: string;
  rol: RolGuardable;
  permisos?: string[] | null;
  foto?: string;
  activo?: boolean;
};

function validarCorreo(correo?: string): { valor?: string; error?: string } {
  const limpio = correo?.trim().toLowerCase() ?? "";
  if (!limpio) return {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio)) {
    return { error: "ese correo no parece válido: revísalo o déjalo vacío" };
  }
  return { valor: limpio };
}

function validarUsuario(usuario?: string): { valor?: string; error?: string } {
  const limpio = usuario?.trim().toLowerCase() ?? "";
  if (!limpio) return {};
  if (!/^[a-z0-9._-]{3,40}$/.test(limpio)) {
    return {
      error:
        "el usuario lleva de 3 a 40 caracteres: letras, números, punto, guion y guion bajo",
    };
  }
  return { valor: limpio };
}

function exigirIdentidad(correo?: string, usuario?: string): void {
  if (!correo && !usuario) {
    throw new Error("Pon al menos un correo o un usuario para poder entrar.");
  }
}

export function crearCuenta(datos: DatosCuenta): CuentaPublica {
  const nombre = datos.nombre.trim().slice(0, 80);
  const correoV = validarCorreo(datos.correo);
  const usuarioV = validarUsuario(datos.usuario);
  const correo = correoV.valor;
  const usuario = usuarioV.valor;
  const contrasena = datos.contrasena ?? "";

  if (!nombre) throw new Error("la cuenta necesita un nombre");
  if (correoV.error) throw new Error(correoV.error);
  if (usuarioV.error) throw new Error(usuarioV.error);
  exigirIdentidad(correo, usuario);
  if (contrasena.length < 6) {
    throw new Error("la contraseña necesita al menos 6 caracteres");
  }
  if (!rolGuardableValido(datos.rol)) {
    throw new Error("el rol no es válido");
  }

  let permisos: string[] | null = null;
  if (datos.permisos && Array.isArray(datos.permisos)) {
    const validos = datos.permisos.filter(permisoValido);
    if (datos.permisos.length && !validos.length) {
      throw new Error("los permisos no son válidos");
    }
    permisos = validos.length ? validos : null;
  }

  const lista = leer();
  if (correo && lista.some((c) => c.correo?.toLowerCase() === correo)) {
    throw new Error("ya existe una cuenta con ese correo");
  }
  if (usuario && lista.some((c) => c.usuario?.toLowerCase() === usuario)) {
    throw new Error("ya existe una cuenta con ese usuario");
  }

  const credencial = nuevaCredencial(contrasena);
  const cuenta: CuentaInterna = {
    id: `c-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
    nombre,
    correo,
    usuario,
    foto: datos.foto,
    rol: datos.rol,
    ...(permisos ? { permisos } : {}),
    activo: datos.activo ?? true,
    creadoISO: new Date().toISOString(),
    ...credencial,
  };
  escribir([...lista, cuenta]);
  return publica(cuenta);
}

export function editarCuenta(
  id: string,
  cambios: Partial<DatosCuenta> & { activo?: boolean },
): CuentaPublica | null {
  const lista = leer();
  const i = lista.findIndex((c) => c.id === id);
  if (i < 0) return null;

  const pierdeElPuesto =
    lista[i].rol === "dueno" &&
    lista[i].activo &&
    (cambios.activo === false ||
      (typeof cambios.rol === "string" && cambios.rol !== "dueno"));
  if (
    pierdeElPuesto &&
    pinEstaDesactivado() &&
    !lista.some((c, j) => j !== i && c.rol === "dueno" && c.activo)
  ) {
    throw new Error(
      "El PIN de acceso está desactivado y esta es la única cuenta de dueño activa: no puedes quitarla. Fija un PIN nuevo en Configuración → Acceso (o crea otra cuenta de dueño) antes.",
    );
  }

  if (typeof cambios.nombre === "string") {
    const nombre = cambios.nombre.trim().slice(0, 80);
    if (!nombre) throw new Error("la cuenta necesita un nombre");
    lista[i].nombre = nombre;
  }
  if (cambios.correo !== undefined) {
    const correoV = validarCorreo(cambios.correo);
    if (correoV.error) throw new Error(correoV.error);
    const correo = correoV.valor;
    if (
      correo &&
      lista.some((c, j) => j !== i && c.correo?.toLowerCase() === correo)
    ) {
      throw new Error("ya existe una cuenta con ese correo");
    }
    lista[i].correo = correo;
  }
  if (cambios.usuario !== undefined) {
    const usuarioV = validarUsuario(cambios.usuario);
    if (usuarioV.error) throw new Error(usuarioV.error);
    const usuario = usuarioV.valor;
    if (
      usuario &&
      lista.some((c, j) => j !== i && c.usuario?.toLowerCase() === usuario)
    ) {
      throw new Error("ya existe una cuenta con ese usuario");
    }
    lista[i].usuario = usuario;
  }
  if (!lista[i].correo && !lista[i].usuario) {
    throw new Error("Pon al menos un correo o un usuario para poder entrar.");
  }
  if (typeof cambios.rol === "string") {
    if (!rolGuardableValido(cambios.rol)) {
      throw new Error("el rol no es válido");
    }
    lista[i].rol = cambios.rol;

    if (cambios.rol !== "dueno") delete lista[i].permisos;
  }
  if (cambios.permisos !== undefined) {
    if (cambios.permisos === null || !cambios.permisos.length) {
      delete lista[i].permisos;
    } else {
      const validos = cambios.permisos.filter(permisoValido);
      if (!validos.length) throw new Error("los permisos no son válidos");
      lista[i].permisos = validos;
    }
  }
  if (typeof cambios.activo === "boolean") {
    lista[i].activo = cambios.activo;
  }
  if (cambios.foto !== undefined) {
    lista[i].foto = cambios.foto || undefined;
  }
  if (typeof cambios.contrasena === "string" && cambios.contrasena) {
    if (cambios.contrasena.length < 6) {
      throw new Error("la contraseña necesita al menos 6 caracteres");
    }
    Object.assign(lista[i], nuevaCredencial(cambios.contrasena));
  }
  escribir(lista);
  return publica(lista[i]);
}

export function eliminarCuenta(id: string): boolean {
  const lista = leer();
  const cuenta = lista.find((c) => c.id === id);
  if (!cuenta) return false;

  if (
    cuenta.rol === "dueno" &&
    cuenta.activo &&
    pinEstaDesactivado() &&
    !lista.some((c) => c.id !== id && c.rol === "dueno" && c.activo)
  ) {
    throw new Error(
      "El PIN de acceso está desactivado y esta es la única cuenta de dueño activa: no puedes borrarla. Fija un PIN nuevo en Configuración → Acceso (o crea otra cuenta de dueño) antes.",
    );
  }
  if (cuenta.foto?.startsWith("/api/biblioteca/cuenta-foto/")) {
    try {
      fs.rmSync(path.join(DIR_FOTOS_CUENTAS, path.basename(cuenta.foto)), {
        force: true,
      });
    } catch {}
  }
  escribir(lista.filter((c) => c.id !== id));
  return true;
}

export function leerCuentas(): CuentaPublica[] {
  return leer()
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map(publica);
}

export function cambiarDatosPropios(
  id: string,
  cambios: {
    contrasenaActual?: string;
    nuevaContrasena?: string;
    correo?: string;
    usuario?: string;
    nombre?: string;
    foto?: string | null;
  },
): { cuenta: CuentaPublica; tocados: string[] } {
  const lista = leer();
  const i = lista.findIndex((c) => c.id === id);
  if (i < 0) throw new Error("esa cuenta no existe");
  const tocados: string[] = [];

  const sensible =
    cambios.nuevaContrasena !== undefined || cambios.correo !== undefined;
  if (sensible) {
    if (
      !cambios.contrasenaActual ||
      !contrasenaCorrecta(lista[i], cambios.contrasenaActual)
    ) {
      throw new Error("escribe tu contraseña actual para hacer este cambio");
    }
  }

  if (typeof cambios.nuevaContrasena === "string" && cambios.nuevaContrasena) {
    if (cambios.nuevaContrasena.length < 6) {
      throw new Error("la contraseña necesita al menos 6 caracteres");
    }
    Object.assign(lista[i], nuevaCredencial(cambios.nuevaContrasena));
    tocados.push("contraseña");
  }
  if (cambios.correo !== undefined) {
    const correoV = validarCorreo(cambios.correo);
    if (correoV.error) throw new Error(correoV.error);
    const correo = correoV.valor;
    if (correo && lista.some((c, j) => j !== i && c.correo?.toLowerCase() === correo)) {
      throw new Error("ya existe una cuenta con ese correo");
    }
    lista[i].correo = correo;
    tocados.push("correo");
  }
  if (cambios.usuario !== undefined) {
    const usuarioV = validarUsuario(cambios.usuario);
    if (usuarioV.error) throw new Error(usuarioV.error);
    const usuario = usuarioV.valor;
    if (usuario && lista.some((c, j) => j !== i && c.usuario?.toLowerCase() === usuario)) {
      throw new Error("ya existe una cuenta con ese usuario");
    }
    lista[i].usuario = usuario;
    tocados.push("usuario");
  }
  if (typeof cambios.nombre === "string" && cambios.nombre.trim()) {
    lista[i].nombre = cambios.nombre.trim().slice(0, 80);
    tocados.push("nombre");
  }
  if (cambios.foto !== undefined) {
    lista[i].foto = cambios.foto || undefined;
    tocados.push("foto");
  }

  if (!lista[i].correo && !lista[i].usuario) {
    throw new Error("Pon al menos un correo o un usuario para poder entrar.");
  }
  escribir(lista);
  return { cuenta: publica(lista[i]), tocados };
}

export function leerCuentasRespaldo(): CuentaInterna[] {
  return leer();
}

export function recuperarCuentas(entrantes: unknown[]): number {
  const actuales = leer();
  const ids = new Set(actuales.map((c) => c.id));
  const credenciales = new Set(
    actuales.map(
      (c) =>
        `${c.correo?.toLowerCase() ?? ""}|${c.usuario?.toLowerCase() ?? ""}`,
    ),
  );
  let agregadas = 0;

  for (const entrante of entrantes) {
    if (!entrante || typeof entrante !== "object") continue;
    const cuenta = entrante as Partial<CuentaInterna>;
    if (
      typeof cuenta.id !== "string" ||
      !cuenta.id ||
      typeof cuenta.nombre !== "string" ||
      !cuenta.nombre.trim() ||
      typeof cuenta.sal !== "string" ||
      !cuenta.sal ||
      typeof cuenta.hash !== "string" ||
      !cuenta.hash ||
      !rolGuardableValido(String(cuenta.rol))
    ) {
      continue;
    }
    if (ids.has(cuenta.id)) continue;
    const llave = `${cuenta.correo?.toLowerCase() ?? ""}|${cuenta.usuario?.toLowerCase() ?? ""}`;
    if (credenciales.has(llave)) continue;

    actuales.push({
      id: cuenta.id,
      nombre: cuenta.nombre.trim().slice(0, 80),
      correo: cuenta.correo,
      usuario: cuenta.usuario,
      foto: cuenta.foto,
      rol: cuenta.rol as RolGuardable,
      ...(Array.isArray(cuenta.permisos)
        ? { permisos: cuenta.permisos.filter(permisoValido) }
        : {}),
      activo: cuenta.activo !== false,
      creadoISO:
        typeof cuenta.creadoISO === "string"
          ? cuenta.creadoISO
          : new Date().toISOString(),
      sal: cuenta.sal,
      hash: cuenta.hash,
    });
    ids.add(cuenta.id);
    credenciales.add(llave);
    agregadas++;
  }

  if (agregadas) escribir(actuales);
  return agregadas;
}

export function guardarFotoCuenta(datos: Buffer): string {
  const imagen = esImagenValida(datos);
  if (!imagen) throw new Error(`La foto: ${motivoRechazoImagen(datos)}`);
  fs.mkdirSync(DIR_FOTOS_CUENTAS, { recursive: true });
  const nombre = nombreServidor("c-", imagen.ext);
  fs.writeFileSync(path.join(DIR_FOTOS_CUENTAS, nombre), datos);
  return `/api/biblioteca/cuenta-foto/${nombre}`;
}
