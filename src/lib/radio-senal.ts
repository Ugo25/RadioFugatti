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

export type Pedido<T> =
  | { estado: "ok"; valor: T }
  | { estado: "sinRespuesta" }
  | { estado: "sinRed" };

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
    return vencido || senal?.aborted
      ? { estado: "sinRespuesta" }
      : { estado: "sinRed" };
  } finally {
    clearTimeout(fuera);
    senal?.removeEventListener("abort", alAbandonar);
  }
}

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
