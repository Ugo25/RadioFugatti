import { RADIO_CONFIG, type EstadoSenal } from "./radio-config";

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

export async function pedirSenal(): Promise<EstadoSenal> {
  try {
    const res = await fetch(`${RADIO_CONFIG.apiBase}/now-playing`, {
      cache: "no-store",
    });

    const data = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & {
          silenciada?: boolean;
        })
      | null;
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
    const siguiente = data.siguiente as
      | { id?: unknown; audioUrl?: unknown }
      | undefined;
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
        empezoISO: cadena(data.empezoISO) ?? cadena(data.started_at),
        audioUrl: cadena(data.audioUrl),
        letra: Array.isArray(data.letra) ? (data.letra as string[]) : undefined,
        origen: "biblioteca",
        siguienteId: cadena(siguiente?.id),
        siguienteUrl: cadena(siguiente?.audioUrl),
      },
    };
  } catch {
    return { tipo: "apagada" };
  }
}

export async function obtenerOyentes(registrar = true): Promise<number | null> {
  try {
    const res = await fetch(`${RADIO_CONFIG.apiBase}/listeners`, {
      cache: "no-store",

      headers:
        registrar && idCliente() ? { "X-Cliente-Id": idCliente() } : undefined,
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
  } catch {
    return null;
  }
}
