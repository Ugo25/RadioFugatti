import {
  RADIO_CONFIG,
  type EstadoSenal,
  type SiguienteCancion,
} from "./radio-config";

function idCliente(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem("fugatti-cliente");
    if (!id) {
      id =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem("fugatti-cliente", id);
    }
    return id;
  } catch {
    return "";
  }
}

function cadena(v: unknown): string | undefined {
  return typeof v === "string" && v ? v : undefined;
}

// Pasa "cuándo empezó la canción" de la hora del servidor a la de este
// dispositivo, para que el punto en vivo no dependa de que ambos relojes
// coincidan. Como hora del servidor al responder se toma el punto medio entre
// pedir y recibir. Sin la hora del servidor, se usa la fecha tal cual llega.
function alRelojDelCliente(
  empezoISO: string | undefined,
  servidorISO: string | undefined,
  pedidoMs: number,
  recibidoMs: number,
): string | undefined {
  if (!empezoISO) return undefined;
  const empezoMs = Date.parse(empezoISO);
  const servidorMs = servidorISO ? Date.parse(servidorISO) : NaN;
  if (!Number.isFinite(empezoMs) || !Number.isFinite(servidorMs)) {
    return empezoISO;
  }
  const aquiMs = recibidoMs - (recibidoMs - pedidoMs) / 2;
  return new Date(empezoMs + (aquiMs - servidorMs)).toISOString();
}

// Cómo salió una petición con tope.
export type Pedido<T> =
  | { estado: "ok"; valor: T }
  | { estado: "sinRespuesta" }
  | { estado: "sinRed" };

// Hace una petición con tope de tiempo: si tarda más de `ms`, se abandona la
// operación (`senal`) o falla la red, se corta. Devuelve lo que devuelva
// `hacer`, o por qué no llegó la respuesta completa.
export async function conTope<T>(
  ms: number,
  senal: AbortSignal | undefined,
  hacer: (senal: AbortSignal) => Promise<T>,
): Promise<Pedido<T>> {
  const ctrl = new AbortController();
  const alAbandonar = () => ctrl.abort();
  senal?.addEventListener("abort", alAbandonar, { once: true });
  if (senal?.aborted) ctrl.abort();
  let vencido = false;
  const fuera = setTimeout(() => {
    vencido = true;
    ctrl.abort();
  }, ms);
  try {
    return { estado: "ok", valor: await hacer(ctrl.signal) };
  } catch {
    // Cortada por el tope o por la operación: la red no dijo que no.
    return vencido || senal?.aborted
      ? { estado: "sinRespuesta" }
      : { estado: "sinRed" };
  } finally {
    clearTimeout(fuera);
    senal?.removeEventListener("abort", alAbandonar);
  }
}

// Pide la señal. Con `senal`, un toque en el botón la corta. Si la red no
// contesta en RADIO_CONFIG.topeSenalMs (o se cortó), devuelve "sinRespuesta"
// con motivo "tarda"; si la petición falló, con motivo "red".
export async function pedirSenal(senal?: AbortSignal): Promise<EstadoSenal> {
  const pedidoMs = Date.now();
  let recibidoMs = pedidoMs;
  const leido = await conTope(
    RADIO_CONFIG.topeSenalMs,
    senal,
    async (propia) => {
      const res = await fetch(`${RADIO_CONFIG.apiBase}/now-playing`, {
        cache: "no-store",
        signal: propia,
      });
      recibidoMs = Date.now();
      const data = (await res.json().catch(() => null)) as
        | (Record<string, unknown> & {
            silenciada?: boolean;
          })
        | null;
      return { res, data };
    },
  );
  // No contestó a tiempo (colgada) o la petición falló (sin red).
  if (leido.estado !== "ok") {
    return {
      tipo: "sinRespuesta",
      motivo: leido.estado === "sinRed" ? "red" : "tarda",
    };
  }
  const { res, data } = leido.valor;

  if (data && data.silenciada === true) {
    return {
      tipo: "silencio",
      motivo: data.motivo === "nocturno" ? "nocturno" : "emergencia",
      reanudacionISO: cadena(data.reanudacionISO),
      titulo: cadena(data.titulo),
      detalle: cadena(data.detalle),
      mensaje: cadena(data.mensaje),
    };
  }
  if (!res.ok || !data || !data.titulo) return { tipo: "apagada" };
  const siguiente = data.siguiente as Record<string, unknown> | undefined;
  const siguienteId = cadena(siguiente?.id);
  const siguienteTitulo = cadena(siguiente?.titulo);
  const siguienteUrl = cadena(siguiente?.audioUrl);
  const siguientePista: SiguienteCancion | undefined =
    siguienteId && siguienteTitulo && siguienteUrl
      ? {
          id: siguienteId,
          titulo: siguienteTitulo,
          artista: cadena(siguiente?.artista) ?? "",
          album: cadena(siguiente?.album),
          portada: cadena(siguiente?.portada),
          duracionSeg:
            typeof siguiente?.duracionSeg === "number"
              ? siguiente.duracionSeg
              : undefined,
          audioUrl: siguienteUrl,
        }
      : undefined;
  return {
    tipo: "cancion",
    cancion: {
      id: String(data.id ?? data.titulo),
      titulo: String(data.titulo),
      artista: data.artista
        ? String(data.artista)
            .split(",")
            .map((a: string) => a.trim())
            .filter(Boolean)
            .join(", ")
        : "",
      album: cadena(data.album),
      portada: cadena(data.portada) ?? cadena(data.cover),
      duracionSeg:
        typeof data.duracionSeg === "number"
          ? data.duracionSeg
          : typeof data.duration_sec === "number"
            ? data.duration_sec
            : undefined,
      empezoISO: alRelojDelCliente(
        cadena(data.empezoISO) ?? cadena(data.started_at),
        cadena(data.servidorISO),
        pedidoMs,
        recibidoMs,
      ),
      audioUrl: cadena(data.audioUrl),
      letra: Array.isArray(data.letra) ? (data.letra as string[]) : undefined,
      origen: "biblioteca",
      siguienteId,
      siguienteUrl,
      siguiente: siguientePista,
    },
  };
}

// También con tope: si la red se cuelga, el contador de oyentes vuelve a
// intentarlo en la siguiente vuelta en lugar de quedarse esperando.
export async function obtenerOyentes(registrar = true): Promise<number | null> {
  const pedido = await conTope(
    RADIO_CONFIG.topeSenalMs,
    undefined,
    async (senal) => {
      const res = await fetch(`${RADIO_CONFIG.apiBase}/listeners`, {
        cache: "no-store",
        headers:
          registrar && idCliente() ? { "X-Cliente-Id": idCliente() } : undefined,
        signal: senal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      const valor =
        typeof data.espectadores === "number"
          ? data.espectadores
          : typeof data.listeners === "number"
            ? data.listeners
            : typeof data.oyentes === "number"
              ? data.oyentes
              : null;
      return valor;
    },
  );
  return pedido.estado === "ok" ? pedido.valor : null;
}
