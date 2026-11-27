import { consultaTodas, ejecutar, conexion } from "./db";

export type PuntoOyentes = { t: number; n: number };

const VIDA_LATIDO = 70_000;
const PASO_MS = 5 * 60 * 1000;
const RETENCION_MS = 24 * 60 * 60 * 1000;

const VENCIMIENTO_CARRY = 6 * PASO_MS;

const latidos = new Map<string, number>();
let muestras: PuntoOyentes[] | null = null;
let escribiendo = false;

function leerMuestras(): PuntoOyentes[] {
  if (muestras) return muestras;
  muestras = consultaTodas<{ t: number; n: number }>(
    "SELECT t, n FROM oyentes ORDER BY t",
  ).filter((p) => typeof p.t === "number" && typeof p.n === "number");
  return muestras;
}

function escribirMuestras(): void {
  if (escribiendo || !muestras) return;
  escribiendo = true;
  try {
    conexion();
    ejecutar("BEGIN IMMEDIATE");
    try {
      ejecutar("DELETE FROM oyentes");
      const stmt = conexion().prepare(
        "INSERT INTO oyentes (t, n) VALUES (?, ?)",
      );
      for (const p of muestras) stmt.run(p.t, p.n);
      ejecutar("COMMIT");
    } catch (error) {
      ejecutar("ROLLBACK");
      throw error;
    }
  } catch {
  } finally {
    escribiendo = false;
  }
}

export function puntosOyentes(): PuntoOyentes[] {
  return [...leerMuestras()];
}

export function fusionarHistorial(entrantes: PuntoOyentes[]): boolean {
  const actuales = leerMuestras();
  const porT = new Map(actuales.map((p) => [p.t, p]));
  let nuevos = 0;
  for (const p of entrantes) {
    if (!p || typeof p.t !== "number" || typeof p.n !== "number") continue;
    if (!porT.has(p.t)) {
      porT.set(p.t, { t: p.t, n: p.n });
      nuevos++;
    }
  }
  if (!nuevos) return false;
  muestras = [...porT.values()].sort((a, b) => a.t - b.t);
  const vencimiento = Date.now() - RETENCION_MS;
  while (muestras.length && muestras[0].t < vencimiento) muestras.shift();
  escribirMuestras();
  return true;
}

export function contarOyentes(id: string, ahora = Date.now()): number {
  for (const [clave, cuando] of latidos) {
    if (ahora - cuando > VIDA_LATIDO) latidos.delete(clave);
  }
  if (id) latidos.set(id, ahora);
  const n = latidos.size;

  const lista = leerMuestras();
  const paso = Math.floor(ahora / PASO_MS);
  const t = paso * PASO_MS;
  const ultima = lista[lista.length - 1];
  if (ultima && ultima.t === t) {
    ultima.n = Math.max(ultima.n, n);
  } else {
    lista.push({ t, n });
    const vencimiento = ahora - RETENCION_MS;
    while (lista.length && lista[0].t < vencimiento) lista.shift();
    escribirMuestras();
  }
  return n;
}

export function historialOyentes(ahora = Date.now()): {
  puntos: PuntoOyentes[];
  pico: number;
  promedio: number;
} {
  const crudas = leerMuestras().filter((p) => p.t >= ahora - RETENCION_MS);
  const puntos: PuntoOyentes[] = [];
  const pasoInicial = Math.floor((ahora - RETENCION_MS) / PASO_MS);
  const pasoFinal = Math.floor(ahora / PASO_MS);
  let i = 0;
  let valor = 0;
  let ultimaMuestra = -Infinity;
  for (let paso = pasoInicial; paso <= pasoFinal; paso++) {
    const t = paso * PASO_MS;
    while (i < crudas.length && crudas[i].t <= t) {
      valor = crudas[i].n;
      ultimaMuestra = crudas[i].t;
      i++;
    }
    if (t - ultimaMuestra > VENCIMIENTO_CARRY) valor = 0;
    puntos.push({ t, n: valor });
  }
  const pico = puntos.reduce((max, p) => Math.max(max, p.n), 0);
  const promedio = puntos.length
    ? Math.round((puntos.reduce((s, p) => s + p.n, 0) / puntos.length) * 10) /
      10
    : 0;
  return { puntos, pico, promedio };
}
