import fs from "node:fs";
import path from "node:path";
import { DIR_SITIO_IMAGENES } from "@/lib/festival-datos";

export const dynamic = "force-dynamic";

const TIPOS: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ archivo: string }> },
) {
  const { archivo: crudo } = await params;
  const nombre = path.basename(decodeURIComponent(crudo));

  if (!/^[a-z]+-[a-z0-9-]+\.[a-z]+$/.test(nombre)) {
    return new Response(null, { status: 400 });
  }
  const ext = path.extname(nombre).toLowerCase();
  if (!TIPOS[ext]) return new Response(null, { status: 400 });

  let datos: Buffer;
  try {
    datos = fs.readFileSync(path.join(DIR_SITIO_IMAGENES, nombre));
  } catch {
    return new Response(null, { status: 404 });
  }

  return new Response(new Uint8Array(datos), {
    status: 200,
    headers: {
      "Content-Type": TIPOS[ext],
      "Cache-Control": "public, max-age=604800, immutable",
    },
  });
}
