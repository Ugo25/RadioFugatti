import { leerAjuste, escribirAjuste, tocarCentinela } from "./db";

const CLAVE = "estadoRadio";

const ZONA_DEFECTO = "America/Mazatlan";

function zonasConocidas(): Set<string> {
  try {
    const zonas = (
      Intl as unknown as {
        supportedValuesOf(clave: string): string[];
      }
    ).supportedValuesOf("timeZone");
    return zonas?.length ? new Set(zonas) : new Set([ZONA_DEFECTO]);
  } catch {
    return new Set([ZONA_DEFECTO]);
  }
}

export function zonaValida(zona: unknown): zona is string {
  return typeof zona === "string" && zonasConocidas().has(zona);
}

export function leerZona(): string {
  const config = leerAjuste<Record<string, unknown>>("config");
  const festival = config?.festival;
  const zona =
    festival && typeof festival === "object"
      ? (festival as Record<string, unknown>).zonaHoraria
      : undefined;
  return zonaValida(zona) ? zona : ZONA_DEFECTO;
}

export type SilencioNocturno = {
  activo: boolean;
  desde: string;
  hasta: string;
};

export type EstadoRadio = {
  emergencia: { desde: number; hasta: number };
  nocturno: SilencioNocturno;
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function base(): EstadoRadio {
  return {
    emergencia: { desde: 0, hasta: 0 },
    nocturno: { activo: false, desde: "23:00", hasta: "06:00" },
  };
}

export function horaValida(hora: unknown): hora is string {
  return typeof hora === "string" && HORA.test(hora);
}

export function leerEstadoRadio(): EstadoRadio {
  const datos = (leerAjuste<Partial<EstadoRadio>>(CLAVE) ??
    {}) as Partial<EstadoRadio>;
  const baseActual = base();
  return {
    emergencia: {
      desde: Number(datos?.emergencia?.desde) || 0,
      hasta: Number(datos?.emergencia?.hasta) || 0,
    },
    nocturno: {
      activo: !!datos?.nocturno?.activo,
      desde: horaValida(datos?.nocturno?.desde)
        ? datos.nocturno.desde
        : baseActual.nocturno.desde,
      hasta: horaValida(datos?.nocturno?.hasta)
        ? datos.nocturno.hasta
        : baseActual.nocturno.hasta,
    },
  };
}

export function escribirEstadoRadio(estado: EstadoRadio): void {
  try {
    escribirAjuste(CLAVE, estado);
    tocarCentinela("silencio");
  } catch {}
}

function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

function minutosDelDia(ahora: number, zona = leerZona()): number {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: zona,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ahora));
  const hora = Number(partes.find((p) => p.type === "hour")?.value ?? 0);
  const minuto = Number(partes.find((p) => p.type === "minute")?.value ?? 0);
  return hora * 60 + minuto;
}

function instanteEnZona(
  hora: string,
  ahora: number,
  zona = leerZona(),
): number {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ahora));
  const datos: Record<string, string> = {};
  for (const p of partes) datos[p.type] = p.value;

  const supuesto = Date.parse(
    `${datos.year}-${datos.month}-${datos.day}T${hora}:00Z`,
  );
  const ahoraLocal = Date.parse(
    `${datos.year}-${datos.month}-${datos.day}T${datos.hour}:${datos.minute}:00Z`,
  );
  let offset = ahoraLocal - ahora;
  let instante = supuesto - offset;

  const localSupuesto = Date.parse(
    `${datos.year}-${datos.month}-${datos.day}T${hora}:00Z`,
  );
  const recheck = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instante));
  const datos2: Record<string, string> = {};
  for (const p of recheck) datos2[p.type] = p.value;
  const ahoraLocal2 = Date.parse(
    `${datos2.year}-${datos2.month}-${datos2.day}T${datos2.hour}:${datos2.minute}:00Z`,
  );
  offset = ahoraLocal2 - instante;
  instante = localSupuesto - offset;
  return instante;
}

export function finDelDiaDelEvento(
  fechaISO: string,
  zona = leerZona(),
  margenMin = Number(process.env.EVENTO_MARGEN_MIN ?? "0") || 0,
): number {
  const inicio = Date.parse(fechaISO);
  if (!Number.isFinite(inicio)) return Number.NaN;

  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(inicio));
  const datos: Record<string, string> = {};
  for (const p of partes) datos[p.type] = p.value;

  const medianocheSiguiente = instanteEnZona(
    "00:00",
    inicio + 24 * 60 * 60 * 1000,
    zona,
  );
  return medianocheSiguiente - 1 + margenMin * 60 * 1000;
}

export type EstadoSilencio = {
  silenciada: boolean;
  motivo: "emergencia" | "nocturno" | null;
  reanudacionISO?: string;
  nocturno: SilencioNocturno;
};

export function estadoSilencio(ahora = Date.now()): EstadoSilencio {
  const estado = leerEstadoRadio();
  const { desde, hasta } = estado.emergencia;
  if (desde > 0 && (hasta === 0 || ahora < hasta)) {
    return {
      silenciada: true,
      motivo: "emergencia",
      reanudacionISO: hasta > 0 ? new Date(hasta).toISOString() : undefined,
      nocturno: estado.nocturno,
    };
  }
  if (estado.nocturno.activo) {
    const zona = leerZona();
    const min = minutosDelDia(ahora, zona);
    const desdeMin = aMinutos(estado.nocturno.desde);
    const hastaMin = aMinutos(estado.nocturno.hasta);
    const dentro =
      desdeMin !== hastaMin &&
      (desdeMin < hastaMin
        ? min >= desdeMin && min < hastaMin
        : min >= desdeMin || min < hastaMin);
    if (dentro) {
      const hoy = instanteEnZona(estado.nocturno.hasta, ahora, zona);
      const reanudacion = hoy > ahora ? hoy : hoy + 24 * 60 * 60 * 1000;
      return {
        silenciada: true,
        motivo: "nocturno",
        reanudacionISO: new Date(reanudacion).toISOString(),
        nocturno: estado.nocturno,
      };
    }
  }
  return { silenciada: false, motivo: null, nocturno: estado.nocturno };
}

export function senalSilenciada(): boolean {
  return estadoSilencio().silenciada;
}

const formatosHora = new Map<string, Intl.DateTimeFormat>();
function formatoHora(zona: string): Intl.DateTimeFormat {
  let f = formatosHora.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    formatosHora.set(zona, f);
  }
  return f;
}

function diaEnZona(instante: number, zona: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instante));
}

export function mensajeNocturno(
  reanudacionISO: string | undefined,
  ahora = Date.now(),
): { titulo: string; detalle: string; mensaje: string } {
  if (!reanudacionISO) {
    return {
      titulo: "Gracias por escuchar",
      detalle: "Volvemos mañana",
      mensaje: "Gracias por escuchar. Volvemos mañana.",
    };
  }
  const reanudacion = Date.parse(reanudacionISO);
  const zona = leerZona();
  const hora = formatoHora(zona).format(new Date(reanudacion));
  const dia =
    diaEnZona(reanudacion, zona) === diaEnZona(ahora, zona) ? "hoy" : "mañana";
  return {
    titulo: "Gracias por escuchar",
    detalle: `Volvemos ${dia} a las ${hora}`,
    mensaje: `Gracias por escuchar. Volvemos ${dia} a las ${hora}.`,
  };
}
