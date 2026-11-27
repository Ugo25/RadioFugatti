import fs from "node:fs";
import {
  borrarCopia,
  estadoCopias,
  hacerCopia,
  rutaCopia,
  guardarAjustes,
} from "@/lib/copias-automaticas";
import { esDueno, quienEntra, sesionValidaConToken } from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function prohibido() {
  return Response.json(
    { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
    { status: 401, headers: NO_STORE },
  );
}

function soloDueno() {
  return Response.json(
    { error: "Las copias automáticas las maneja el dueño de la radio" },
    { status: 403, headers: NO_STORE },
  );
}

export async function GET(req: Request) {
  if (!sesionValidaConToken(req)) return prohibido();
  if (!esDueno(req)) return soloDueno();
  return Response.json(estadoCopias(), { headers: NO_STORE });
}

export async function PATCH(req: Request) {
  if (!sesionValidaConToken(req)) return prohibido();
  if (!esDueno(req)) return soloDueno();

  const cuerpo = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!cuerpo || typeof cuerpo !== "object") {
    return Response.json(
      { error: "No llegó ningún cambio que guardar." },
      { status: 400, headers: NO_STORE },
    );
  }

  const quien = quienEntra(req);
  const nombre = quien?.nombre ?? "el dueño";
  const { ajustes, ignorados } = guardarAjustes(cuerpo as never);

  const cambios: string[] = [];
  if ("activada" in cuerpo)
    cambios.push(ajustes.activada ? "encendidas" : "apagadas");
  if ("frecuencia" in cuerpo)
    cambios.push(`frecuencia: ${textoFrecuencia(ajustes.frecuencia)}`);
  if ("hora" in cuerpo) cambios.push(`hora: ${ajustes.hora}`);
  if ("conservar" in cuerpo) cambios.push(`conservar ${ajustes.conservar}`);
  registrarEvento(
    nombre,
    "Ajustes de copias automáticas",
    cambios.join(" · ") || "sin cambios",
  );

  return Response.json(
    {
      ok: true,
      ajustes,
      ...(ignorados.length
        ? {
            aviso:
              "Algún valor no se pudo guardar: revisa los campos marcados.",
          }
        : {}),
    },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  if (!sesionValidaConToken(req)) return prohibido();
  if (!esDueno(req)) return soloDueno();

  const cuerpo = (await req.json().catch(() => null)) as {
    accion?: string;
    nombre?: string;
  } | null;

  if (cuerpo?.accion === "hacer-ahora") {
    const quien = quienEntra(req);
    const r = await hacerCopia(quien?.nombre ?? "el dueño", {
      automatica: false,
    });
    return Response.json(
      r.ok
        ? {
            ok: true,
            aviso: `Copia hecha: ${(r.bytes! / 1024 / 1024).toFixed(1)} MB con ${r.canciones} canciones y ${r.cuentas} cuentas.`,
            archivo: r.archivo,
          }
        : { ok: false, error: r.motivo ?? "La copia no se pudo hacer." },
      { status: r.ok ? 200 : 500, headers: NO_STORE },
    );
  }

  if (cuerpo?.accion === "descargar") {
    const ruta = rutaCopia(String(cuerpo.nombre ?? ""));
    if (!ruta) {
      return Response.json(
        { error: "Esa copia ya no está: actualiza la lista." },
        { status: 404, headers: NO_STORE },
      );
    }
    const quien = quienEntra(req);
    registrarEvento(
      quien?.nombre ?? "el dueño",
      "Copia descargada",
      String(cuerpo.nombre),
    );
    const zip = new Uint8Array(fs.readFileSync(ruta));
    return new Response(zip, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${cuerpo.nombre}"`,
        ...NO_STORE,
      },
    });
  }

  if (cuerpo?.accion === "borrar") {
    const quien = quienEntra(req);
    const ok = borrarCopia(
      quien?.nombre ?? "el dueño",
      String(cuerpo.nombre ?? ""),
    );
    return Response.json(
      ok
        ? { ok: true, aviso: "Copia borrada." }
        : { error: "Esa copia ya no está o no se pudo borrar." },
      { status: ok ? 200 : 404, headers: NO_STORE },
    );
  }

  return Response.json(
    { error: "Esa acción no existe." },
    { status: 400, headers: NO_STORE },
  );
}

function textoFrecuencia(f: string): string {
  return f === "6h"
    ? "cada 6 horas"
    : f === "12h"
      ? "cada 12 horas"
      : f === "semanal"
        ? "semanal"
        : f === "nunca"
          ? "nunca (desactivadas)"
          : "diaria";
}
