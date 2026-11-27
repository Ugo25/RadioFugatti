import { historialOyentes } from "@/lib/oyentes";

export const dynamic = "force-dynamic";


export async function GET() {
  const { puntos, pico, promedio } = historialOyentes();
  return Response.json(
    { puntos, pico, promedio },
    { headers: { "Cache-Control": "no-store" } },
  );
}
