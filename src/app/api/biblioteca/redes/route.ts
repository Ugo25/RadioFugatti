import {
  exigirPermiso,
  quienEntra,
  sesionValidaConToken,
} from "@/lib/gestor-auth";
import { escribirRedes, leerRedes } from "@/lib/redes";
import { registrarEvento } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function prohibido() {
  return Response.json(
    { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
    { status: 401, headers: NO_STORE },
  );
}

export async function GET(req: Request) {
  if (!sesionValidaConToken(req)) return prohibido();
  return Response.json({ redes: leerRedes() }, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  const denegado = exigirPermiso(req, "redes");
  if (denegado) return denegado;
  const cuerpo = (await req.json().catch(() => null)) as {
    redes?: unknown;
  } | null;
  if (!cuerpo || !Array.isArray(cuerpo.redes)) {
    return Response.json(
      { error: "Falta la lista de redes" },
      { status: 400, headers: NO_STORE },
    );
  }
  const redes = escribirRedes(cuerpo.redes);
  const quien = quienEntra(req);
  registrarEvento(
    quien ? `${quien.nombre} (${quien.rol})` : "Desconocido",
    "Enlaces del festival actualizados",
    `${redes.length} enlace(s)`,
  );
  return Response.json({ ok: true, redes }, { headers: NO_STORE });
}
