import path from "node:path";
import { rutaPortadaAlbum } from "@/lib/albumes";
import { respuestaImagen } from "@/lib/imagenes-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ archivo: string }> },
) {
  const { archivo } = await params;
  const ruta = rutaPortadaAlbum(decodeURIComponent(archivo));
  if (!ruta) return new Response(null, { status: 400 });
  return respuestaImagen(
    ruta,
    path.extname(ruta).toLowerCase(),
    "public, max-age=86400",
  );
}
