import crypto from "node:crypto";

type TokenDescarga = {
  permiso: PermisoDescarga;
  creadoMs: number;
};

export type PermisoDescarga = "copias" | "musica";

const VIDA_MS = 5 * 60 * 1000;

const activos = new Map<string, TokenDescarga>();

export function crearTokenDescarga(permiso: PermisoDescarga): string {
  const ahora = Date.now();
  for (const [id, t] of activos) {
    if (ahora - t.creadoMs > VIDA_MS) activos.delete(id);
  }
  const id = crypto.randomBytes(24).toString("base64url");
  activos.set(id, { permiso, creadoMs: ahora });
  return id;
}

export function usarTokenDescarga(
  id: string,
  permiso: PermisoDescarga,
): boolean {
  const t = activos.get(id);
  activos.delete(id);
  if (!t) return false;
  if (t.permiso !== permiso) return false;
  if (Date.now() - t.creadoMs > VIDA_MS) return false;
  return true;
}
