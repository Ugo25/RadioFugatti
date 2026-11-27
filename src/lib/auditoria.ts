import {
  consultaTodas,
  consultaUnica,
  ejecutar,
  conexion,
  leerAjuste,
  escribirAjuste,
} from "./db";

type Retencion = { maxFilas: number; maxDias: number };

const CLAVE_RETENCION = "bitacoraRetencion";

function retencionNumero(entorno: number, guardado?: number): number {
  if (Number.isFinite(entorno) && entorno > 0) return Math.floor(entorno);
  if (guardado !== undefined && Number.isFinite(guardado) && guardado > 0)
    return Math.floor(guardado);
  return 0;
}

function retencion(): Retencion {
  const guardado = leerAjuste<Partial<Retencion>>(CLAVE_RETENCION);
  const filasEntorno = Number(process.env.BITACORA_MAX_FILAS);
  const diasEntorno = Number(process.env.BITACORA_MAX_DIAS);
  return {
    maxFilas: retencionNumero(filasEntorno, guardado?.maxFilas),
    maxDias: retencionNumero(diasEntorno, guardado?.maxDias),
  };
}

export function fijarRetencionGuardada(valor: Retencion): void {
  escribirAjuste(CLAVE_RETENCION, valor);
}

export function verRetencion(): Retencion {
  return retencion();
}

export type EventoAuditoria = {
  fechaISO: string;
  actor: string;
  accion: string;
  detalle?: string;
};

export function registrarEvento(
  actor: string,
  accion: string,
  detalle?: string,
): void {
  const evento: EventoAuditoria = {
    fechaISO: new Date().toISOString(),
    actor: actor.slice(0, 120),
    accion: accion.slice(0, 120),
    ...(detalle ? { detalle: detalle.slice(0, 300) } : {}),
  };
  try {
    conexion()
      .prepare(
        "INSERT INTO auditoria (fechaISO, actor, accion, detalle) VALUES (?, ?, ?, ?)",
      )
      .run(
        evento.fechaISO,
        evento.actor,
        evento.accion,
        evento.detalle ?? null,
      );
    aplicarRetencion();
  } catch {}
}

function aplicarRetencion(): void {
  const { maxFilas, maxDias } = retencion();
  if (!maxFilas && !maxDias) return;
  try {
    if (maxFilas) {
      ejecutar(
        "DELETE FROM auditoria WHERE fila < (" +
          "SELECT fila FROM auditoria ORDER BY fila DESC LIMIT 1 OFFSET ?)",
        [Math.max(0, maxFilas - 1)],
      );
    }
    if (maxDias) {
      ejecutar("DELETE FROM auditoria WHERE fechaISO < ?", [
        new Date(Date.now() - maxDias * 24 * 60 * 60 * 1000).toISOString(),
      ]);
    }
  } catch {}
}

export function importarEventos(eventos: EventoAuditoria[]): number {
  let insertados = 0;
  try {
    const stmt = conexion().prepare(
      "INSERT INTO auditoria (fechaISO, actor, accion, detalle) VALUES (?, ?, ?, ?)",
    );
    for (const evento of eventos) {
      if (
        !evento ||
        typeof evento.fechaISO !== "string" ||
        typeof evento.actor !== "string" ||
        typeof evento.accion !== "string"
      ) {
        continue;
      }
      stmt.run(
        evento.fechaISO,
        evento.actor.slice(0, 120),
        evento.accion.slice(0, 120),
        evento.detalle ? String(evento.detalle).slice(0, 300) : null,
      );
      insertados++;
    }
    aplicarRetencion();
  } catch {}
  return insertados;
}

function filaAEvento(fila: {
  fechaISO: string;
  actor: string;
  accion: string;
  detalle: string | null;
}): EventoAuditoria {
  return {
    fechaISO: fila.fechaISO,
    actor: fila.actor,
    accion: fila.accion,
    ...(fila.detalle ? { detalle: fila.detalle } : {}),
  };
}

export type FiltroBitacora = {
  pagina: number;
  porPagina: number;
  actor?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
};

function dondeYParametros(filtro: {
  actor?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
}): { donde: string; params: string[] } {
  const partes: string[] = [];
  const params: string[] = [];

  const actor = filtro.actor?.trim().toLowerCase();
  if (actor) {
    partes.push("lower(actor) LIKE ?");
    params.push(`%${actor.replace(/[%_]/g, (m) => `\\${m}`)}%`);
  }
  const accion = filtro.accion?.trim().toLowerCase();
  if (accion) {
    partes.push("lower(accion) LIKE ?");
    params.push(`%${accion.replace(/[%_]/g, (m) => `\\${m}`)}%`);
  }

  if (filtro.desde) {
    partes.push("fechaISO >= ?");
    params.push(`${filtro.desde}T00:00:00`);
  }
  if (filtro.hasta) {
    partes.push("fechaISO <= ?");
    params.push(`${filtro.hasta}T23:59:59.999`);
  }
  return {
    donde: partes.length ? ` WHERE ${partes.join(" AND ")}` : "",
    params,
  };
}

export type InformeBitacora = {
  eventos: EventoAuditoria[];
  total: number;
  paginas: number;
};

export function leerEventosFiltrados(filtro: FiltroBitacora): InformeBitacora {
  const porPagina = Math.min(Math.max(1, filtro.porPagina), 100);
  const pagina = Math.max(1, Math.floor(filtro.pagina));
  const { donde, params } = dondeYParametros(filtro);

  const total =
    consultaUnica<{ n: number }>(
      `SELECT COUNT(*) n FROM auditoria${donde}`,
      params,
    )?.n ?? 0;
  const filas = consultaTodas<{
    fechaISO: string;
    actor: string;
    accion: string;
    detalle: string | null;
  }>(
    `SELECT fechaISO, actor, accion, detalle FROM auditoria${donde} ` +
      "ORDER BY fila DESC LIMIT ? OFFSET ?",
    [...params, porPagina, (pagina - 1) * porPagina],
  );
  return {
    eventos: filas.map(filaAEvento),
    total,
    paginas: Math.max(1, Math.ceil(total / porPagina)),
  };
}

export function facetasBitacora(): { actores: string[]; acciones: string[] } {
  return {
    actores: consultaTodas<{ actor: string }>(
      "SELECT DISTINCT actor FROM auditoria ORDER BY actor LIMIT 100",
    ).map((f) => f.actor),
    acciones: consultaTodas<{ accion: string }>(
      "SELECT DISTINCT accion FROM auditoria ORDER BY accion LIMIT 100",
    ).map((f) => f.accion),
  };
}

export function leerEventos(
  pagina = 1,
  porPagina = 25,
): { eventos: EventoAuditoria[]; total: number; paginas: number } {
  return leerEventosFiltrados({
    pagina,
    porPagina,
  });
}

function detalleSensible(detalle: string): boolean {
  return (
    /Client ID\s*[:/]/i.test(detalle) || /client[_-]?id\s*[:=]/i.test(detalle)
  );
}

export function limpiarSecretosViejos(): void {
  const CLAVE = "config";
  const config = leerAjuste<Record<string, unknown>>(CLAVE) ?? {};
  if (config.auditoriaLimpieza === true) return;
  try {
    const filas = consultaTodas<{ fila: number; detalle: string | null }>(
      "SELECT fila, detalle FROM auditoria WHERE detalle IS NOT NULL",
    );
    for (const fila of filas) {
      if (fila.detalle && detalleSensible(fila.detalle)) {
        ejecutar("UPDATE auditoria SET detalle = NULL WHERE fila = ?", [
          fila.fila,
        ]);
      }
    }
    config.auditoriaLimpieza = true;
    escribirAjuste(CLAVE, config);
  } catch {}
}

try {
  limpiarSecretosViejos();
} catch {}
