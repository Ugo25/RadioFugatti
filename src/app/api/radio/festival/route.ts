import {
  creditosRadio,
  eventoActivo,
  leerFestival,
  seccionBoletosVisible,
} from "@/lib/festival-datos";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    {
      festival: leerFestival(),
      eventoActivo: eventoActivo(),
      seccionBoletos: seccionBoletosVisible(),

      creditos: creditosRadio(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
