import fs from "node:fs";
import path from "node:path";

export const TIPOS_IMAGEN_HTTP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export const NOMBRE_IMAGEN_SEGURO =
  /^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpe?g|png|webp)$/i;

export function extensionImagen(nombre: string): string | null {
  const ext = path.extname(nombre).toLowerCase();
  return TIPOS_IMAGEN_HTTP[ext] ? ext : null;
}

export function respuestaImagen(
  ruta: string,
  ext: string,
  cache: string,
): Response {
  let datos: Buffer;
  try {
    datos = fs.readFileSync(ruta);
  } catch {
    return new Response(null, { status: 404 });
  }
  return new Response(new Uint8Array(datos), {
    status: 200,
    headers: {
      "Content-Type": TIPOS_IMAGEN_HTTP[ext] ?? "application/octet-stream",
      "Cache-Control": cache,
    },
  });
}
