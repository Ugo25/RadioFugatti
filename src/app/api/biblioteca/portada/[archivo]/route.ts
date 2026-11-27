import path from "node:path";
import { DIR_BIBLIOTECA, nombreSeguro } from "@/lib/biblioteca";
import { extensionImagen, respuestaImagen } from "@/lib/imagenes-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ archivo: string }> },
) {
  const { archivo: crudo } = await params;
  const nombre = nombreSeguro(decodeURIComponent(crudo));
  const ext = extensionImagen(nombre ?? "");
  if (!nombre || !ext) return new Response(null, { status: 400 });

  return respuestaImagen(
    path.join(DIR_BIBLIOTECA, "portadas", nombre),
    ext,
    "public, max-age=604800, immutable",
  );
}
