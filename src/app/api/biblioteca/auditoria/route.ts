import { exigirPermiso } from "@/lib/gestor-auth";
import { facetasBitacora, leerEventosFiltrados } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(req: Request) {
  const denegado = exigirPermiso(req, "bitacora");
  if (denegado) return denegado;

  const params = new URL(req.url).searchParams;
  const numero = (nombre: string, defecto: number) => {
    const crudo = Number(params.get(nombre) ?? "");
    return Number.isFinite(crudo) && crudo > 0 ? crudo : defecto;
  };
  const fecha = (nombre: string): string | undefined => {
    const crudo = (params.get(nombre) ?? "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(crudo) ? crudo : undefined;
  };

  const porPagina = params.has("porPagina")
    ? Math.min(numero("porPagina", 10), 100)
    : 10;

  const informe = leerEventosFiltrados({
    pagina: numero("pagina", 1),
    porPagina,
    actor: params.get("actor")?.slice(0, 120) ?? undefined,
    accion: params.get("accion")?.slice(0, 120) ?? undefined,
    desde: fecha("desde"),
    hasta: fecha("hasta"),
  });

  if (params.get("facetas") === "1") {
    return Response.json(
      { ...informe, ...facetasBitacora() },
      { headers: NO_STORE },
    );
  }
  return Response.json(informe, { headers: NO_STORE });
}
