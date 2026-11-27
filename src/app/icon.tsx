import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { leerFestival, logoActual } from "@/lib/festival-datos";
export const dynamic = "force-dynamic";
export const size = { width: 256, height: 256 };

const TIPO: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET() {
  const logo = logoActual(leerFestival());

  let datos: Buffer | null = null;
  let tipo = "image/png";
  try {
    const nombre = path.basename(logo);
    if (logo.startsWith("/api/radio/imagen/")) {
      datos = fs.readFileSync(
        path.join(process.cwd(), "media", "imagenes", nombre),
      );
    } else if (logo.startsWith("/") && !logo.includes("..")) {
      datos = fs.readFileSync(path.join(process.cwd(), "public", nombre));
    }
    tipo = TIPO[path.extname(nombre).toLowerCase()] ?? tipo;
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!datos) return new Response(null, { status: 404 });
  const src = `data:${tipo};base64,${datos.toString("base64")}`;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#1d1d1d",
      }}
    >
      <img
        src={src}
        alt=""
        style={{ objectFit: "contain", maxWidth: "100%", maxHeight: "100%" }}
      />
    </div>,
    { width: 256, height: 256 },
  );
}

export default GET;
