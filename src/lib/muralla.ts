import { registrarEvento } from "./auditoria";

let restaurando = false;

export function restauracionEnCurso(): boolean {
  return (
    restaurando ||
    Boolean((globalThis as { migracionPendiente?: string }).migracionPendiente)
  );
}

export function murallaRestauracion<T>(tarea: () => Promise<T>): Promise<T> {
  restaurando = true;
  const apagar = () => {
    restaurando = false;
  };
  return tarea().then(
    (r) => {
      apagar();
      return r;
    },
    (e) => {
      apagar();
      throw e;
    },
  );
}

export function respuestaReintento(): Response {
  const pendiente = (globalThis as { migracionPendiente?: string })
    .migracionPendiente;
  return Response.json(
    pendiente
      ? {
          error:
            "Hay datos de la versión anterior que aún no se han pasado a la nueva base. Pide a quien instaló la radio que la reinicie con el arranque normal.",
          codigo: "migracion_pendiente",
        }
      : {
          error:
            "La radio está restaurando una copia: prueba de nuevo en unos segundos.",
          codigo: "restauracion_en_curso",
        },
    {
      status: 503,
      headers: { "Retry-After": "10", "Cache-Control": "no-store" },
    },
  );
}

export function avisoMuralla(): void {
  try {
    registrarEvento(
      "Sistema",
      "Espera durante la restauración",
      "Una petición llegó mientras se restauraba; se pidió reintento.",
    );
  } catch {}
}
