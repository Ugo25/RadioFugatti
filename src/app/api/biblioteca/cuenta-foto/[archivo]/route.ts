import path from "node:path";
import { DIR_FOTOS_CUENTAS } from "@/lib/cuentas";
import { extensionImagen, respuestaImagen } from "@/lib/imagenes-http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ archivo: string }> },
) {
  const { archivo: crudo } = await params;
  const base = path.basename(decodeURIComponent(crudo));
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(base)) {
    return new Response(null, { status: 400 });
  }
  const ext = extensionImagen(base);
  if (!ext) return new Response(null, { status: 400 });

  return respuestaImagen(
    path.join(DIR_FOTOS_CUENTAS, base),
    ext,
    "public, max-age=604800, immutable",
  );
}
