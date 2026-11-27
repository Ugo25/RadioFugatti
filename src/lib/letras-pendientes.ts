import { escribirAjuste, leerAjuste } from "./db";
import { huellaDeCancion, llaveDuplicado, type CancionBiblioteca } from "./biblioteca";
import { leerIndiceLetras, restaurarLetras, type EntradaLetra } from "./letras";

const CLAVE = "letrasPendientes";

export type LetraPendiente = {
  claveHuella: string;
  claveNombre: string;
  titulo: string;
  artista: string;
  letra?: string;
  instrumental?: boolean;
  actualizadoISO: string;
};

function claveNombreDe(titulo: string, artista: string, duracionSeg: number): string {
  return `${llaveDuplicado(titulo)}|${llaveDuplicado(artista)}|${duracionSeg}`;
}

function leerPendientes(): LetraPendiente[] {
  const crudo = leerAjuste<unknown>(CLAVE);
  if (!Array.isArray(crudo)) return [];
  return crudo.filter(
    (p): p is LetraPendiente =>
      !!p &&
      typeof p === "object" &&
      typeof (p as LetraPendiente).claveHuella === "string" &&
      typeof (p as LetraPendiente).claveNombre === "string" &&
      typeof (p as LetraPendiente).titulo === "string" &&
      typeof (p as LetraPendiente).artista === "string",
  );
}

export function guardarLetrasPendientes(
  canciones: CancionBiblioteca[],
  letras: Record<string, EntradaLetra>,
  presentes?: CancionBiblioteca[],
): number {
  const porId = new Map(canciones.map((c) => [c.id, c]));
  const vivas = presentes ?? [];
  const vivasPorId = new Set(vivas.map((c) => c.id));
  const vivasPorHuella = new Set(vivas.map((c) => c.huella).filter(Boolean));
  const vivasPorNombre = new Set(
    vivas.map((c) => claveNombreDe(c.titulo, c.artista, c.duracionSeg)),
  );
  const actuales = leerIndiceLetras();
  const usados = new Set<string>();
  const pendientes: LetraPendiente[] = [];
  for (const [idViejo, entrada] of Object.entries(letras)) {
    const tieneLetra = !!entrada.letra?.trim();
    const instrumental = entrada.instrumental === true;
    if (!tieneLetra && !instrumental) continue;
    const b = porId.get(idViejo);
    if (!b) continue;
    const yaEsta =
      vivasPorId.has(idViejo) ||
      (b.huella ? vivasPorHuella.has(b.huella) : false) ||
      vivasPorNombre.has(claveNombreDe(b.titulo, b.artista, b.duracionSeg)) ||
      idViejo in actuales;
    if (yaEsta) continue;
    const idUnico = b.huella ? `h:${b.huella}` : `n:${idViejo}`;
    if (usados.has(idUnico)) continue;
    usados.add(idUnico);
    pendientes.push({
      claveHuella: b.huella ?? "",
      claveNombre: claveNombreDe(b.titulo, b.artista, b.duracionSeg),
      titulo: b.titulo,
      artista: b.artista,
      ...(tieneLetra ? { letra: entrada.letra } : {}),
      ...(instrumental ? { instrumental: true } : {}),
      actualizadoISO: entrada.actualizadoISO ?? new Date().toISOString(),
    });
  }
  if (pendientes.length) escribirAjuste(CLAVE, pendientes);
  return pendientes.length;
}

export function reclamarLetrasPendientes(canciones: CancionBiblioteca[]): number {
  const pendientes = leerPendientes();
  if (!pendientes.length) return 0;
  const final = leerIndiceLetras();
  const reclamos: string[] = [];
  for (const cancion of canciones) {
    const huella = cancion.huella ?? huellaDeCancion(cancion) ?? "";
    const claveNombre = claveNombreDe(cancion.titulo, cancion.artista, cancion.duracionSeg);
    const coincidencia = (p: LetraPendiente) =>
      (huella && p.claveHuella === huella) || p.claveNombre === claveNombre;
    const previa = final[cancion.id];
    for (let i = pendientes.length - 1; i >= 0; i--) {
      const p = pendientes[i];
      if (!coincidencia(p)) continue;
      if (!(previa?.letra?.trim() || previa?.instrumental)) {
        final[cancion.id] = {
          titulo: cancion.titulo,
          artista: cancion.artista,
          ...(p.letra ? { letra: p.letra } : {}),
          actualizadoISO: p.actualizadoISO,
          ...(p.instrumental ? { instrumental: true } : {}),
        };
      }
      reclamos.push(p.titulo);
      pendientes.splice(i, 1);
    }
  }
  if (reclamos.length) {
    void restaurarLetras(final);
    if (pendientes.length) escribirAjuste(CLAVE, pendientes);
    else escribirAjuste(CLAVE, []);
  }
  return reclamos.length;
}

export function letrasPendientesGuardadas(): number {
  return leerPendientes().length;
}
