import { pistasSenalBiblioteca, selloBiblioteca } from "./biblioteca";
import { estadoSilencio } from "./estado-radio";
import { pistaAlAire, type PistaAire, type PistaSenal } from "./programacion";
import { consultaUnica, conexion } from "./db";

export type SenalExtendida = {
  pistas: PistaSenal[];
  biblioteca: number;
  origen: number;
};

type EstadoAire = {
  origen: number;
  sello: number;
  pistas: { id: string; duracionMs: number }[];
};

let memo: { senal: SenalExtendida; expira: number; sello: number } | null =
  null;
const VIDA_MEMO_MS = 5 * 60 * 1000;

function leerAire(): EstadoAire | null {
  const fila = consultaUnica<{ origen: number; sello: number; pistas: string }>(
    "SELECT origen, sello, pistas FROM aire WHERE id = 1",
  );
  if (!fila) return null;
  try {
    const pistas = JSON.parse(fila.pistas) as EstadoAire["pistas"];
    return Array.isArray(pistas) && fila.origen > 0
      ? { origen: fila.origen, sello: fila.sello, pistas }
      : null;
  } catch {
    return null;
  }
}

function escribirAire(estado: EstadoAire): void {
  try {
    conexion()
      .prepare(
        "INSERT INTO aire (id, origen, sello, pistas) VALUES (1, ?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET origen = excluded.origen, " +
          "sello = excluded.sello, pistas = excluded.pistas",
      )
      .run(estado.origen, estado.sello, JSON.stringify(estado.pistas));
  } catch {}
}

function huellaPistas(pistas: PistaAire[]): string {
  return pistas.map((p) => `${p.id}:${p.duracionMs}`).join("|");
}

export async function obtenerSenalExtendida(): Promise<SenalExtendida> {
  if (estadoSilencio().silenciada) {
    return { pistas: [], biblioteca: 0, origen: Date.now() };
  }

  const sello = selloBiblioteca();
  if (memo && Date.now() < memo.expira && memo.sello === sello)
    return memo.senal;

  const pistas = await pistasSenalBiblioteca();
  const estado = leerAire();
  const huellaNueva = huellaPistas(pistas);

  let pistasAire = pistas;
  let origen = Date.now();

  if (estado && huellaPistas(estado.pistas) === huellaNueva) {
    origen = estado.origen;
  } else if (estado && estado.pistas.length) {
    const aire = pistaAlAire(estado.pistas, estado.origen);
    if (aire) {
      const idx = pistas.findIndex((p) => p.id === aire.pista.id);
      if (idx >= 0 && aire.transcurridoMs < pistas[idx].duracionMs - 2000) {
        pistasAire = [...pistas.slice(idx), ...pistas.slice(0, idx)];
        origen = Date.now() - aire.transcurridoMs;
      }
    }
  }

  escribirAire({
    origen,
    sello,
    pistas: pistasAire.map((p) => ({ id: p.id, duracionMs: p.duracionMs })),
  });

  const senal: SenalExtendida = {
    pistas: pistasAire,
    biblioteca: pistasAire.length,
    origen,
  };
  memo = { senal, expira: Date.now() + VIDA_MEMO_MS, sello };
  return senal;
}

export function invalidarSenalMemo(): void {
  memo = null;
}
