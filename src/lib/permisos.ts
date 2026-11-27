import type { Rol } from "./cuentas";

export type Permiso =
  | "musica"
  | "apariencia"
  | "sitio"
  | "redes"
  | "bitacora"
  | "resumen"
  | "copias"
  | "cuentas"
  | "integraciones"
  | "acceso"
  | "restaurar";

export const PERMISOS: { id: Permiso; nombre: string }[] = [
  { id: "musica", nombre: "Música: canciones, letras, álbumes y carpetas" },
  {
    id: "apariencia",
    nombre: "Apariencia: logo, cartel, colores y texto grande",
  },
  { id: "sitio", nombre: "Sitio y evento: nombre, fechas, textos y enlaces" },
  { id: "redes", nombre: "Redes sociales" },
  { id: "bitacora", nombre: "Ver la bitácora" },
  { id: "resumen", nombre: "Ver el resumen del panel" },
  { id: "copias", nombre: "Hacer y descargar copias" },
  { id: "cuentas", nombre: "Gestionar cuentas de otras personas" },
  { id: "integraciones", nombre: "Integraciones (Spotify)" },
  { id: "acceso", nombre: "Acceso: el PIN y el acceso de lectura" },
  { id: "restaurar", nombre: "Restaurar copias" },
];

const TODOS = new Set<Permiso>(PERMISOS.map((p) => p.id));

export function permisoValido(p: string): p is Permiso {
  return TODOS.has(p as Permiso);
}

export type RolCuenta =
  | Rol
  | "colaborador"
  | "administrador"
  | "musica"
  | "contenido"
  | "lectura";

export const ROLES: { id: RolCuenta; nombre: string; descripcion: string }[] = [
  {
    id: "dueno",
    nombre: "Dueño",
    descripcion:
      "Todo. Es el único que gestiona dueños, el PIN, las integraciones y las restauraciones.",
  },
  {
    id: "administrador",
    nombre: "Administrador",
    descripcion:
      "Todo, menos el PIN, las integraciones, las restauraciones y gestionar dueños.",
  },
  {
    id: "musica",
    nombre: "Colaborador de música",
    descripcion:
      "Canciones, letras, álbumes y carpetas. (Lo que el colaborador de siempre podía hacer.)",
  },
  {
    id: "contenido",
    nombre: "Colaborador de contenido",
    descripcion: "Apariencia, sitio y evento, redes.",
  },
  {
    id: "lectura",
    nombre: "Solo lectura",
    descripcion:
      "Ve el panel, no cambia nada. (El PIN de lectura queda aparte, como hoy.)",
  },
];

export function nombreRol(rol: string): string {
  const def = ROLES.find((r) => r.id === rol);
  return def?.nombre ?? rol;
}

export function rolValido(rol: string): rol is RolCuenta {
  return ROLES.some((r) => r.id === rol);
}

const PERMISOS_ROL: Record<RolCuenta, Set<Permiso>> = {
  dueno: new Set(TODOS),
  administrador: new Set<Permiso>([
    "musica",
    "apariencia",
    "sitio",
    "redes",
    "bitacora",
    "resumen",
    "copias",
    "cuentas",
  ]),

  colaborador: new Set<Permiso>(["musica"]),
  musica: new Set<Permiso>(["musica"]),
  contenido: new Set<Permiso>(["apariencia", "sitio", "redes"]),
  lectura: new Set<Permiso>(["resumen"]),
};

export function puedeGestionarCuentas(rol: string): boolean {
  return rol === "dueno" || rol === "administrador";
}

export function esRolDueno(rol: string): boolean {
  return rol === "dueno";
}

export function permisosDeCuenta(
  rol: string,
  personalizados?: string[] | null,
): Set<Permiso> {
  if (rol === "dueno") return new Set(TODOS);
  if (personalizados && personalizados.length) {
    const validos = personalizados.filter(permisoValido) as Permiso[];
    if (validos.length) return new Set(validos);
  }
  if (rolValido(rol)) return PERMISOS_ROL[rol];

  return PERMISOS_ROL.musica;
}

export function tienePermiso(
  quien: { rol: string; permisos?: string[] | null } | null,
  permiso: Permiso,
): boolean {
  if (!quien) return false;
  if (quien.rol === "dueno") return true;
  return permisosDeCuenta(quien.rol, quien.permisos).has(permiso);
}
