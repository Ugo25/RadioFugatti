export type Red = {
  nombre: string;
  url: string;
  icono: string;
};

export const ICONOS_RED = [
  "instagram",
  "tiktok",
  "x",
  "youtube",
  "facebook",
  "web",
] as const;

export function iconoValido(v: unknown): string {
  const candidato = typeof v === "string" ? v.trim() : "";
  return (ICONOS_RED as readonly string[]).includes(candidato)
    ? candidato
    : "web";
}

export function esUrlSegura(url: string): boolean {
  return /^https?:\/\S+$/i.test(url.trim());
}

export function urlHref(url: string): string | undefined {
  const limpio = url.trim();
  return esUrlSegura(limpio) ? limpio : undefined;
}

export function adivinarIcono(url: string): string {
  const u = url.toLowerCase();
  if (/(^|\.)instagram\.com|instagr\.am/.test(u)) return "instagram";
  if (/(^|\.)tiktok\.com/.test(u)) return "tiktok";
  if (/(^|\.)(x\.com|twitter\.com)/.test(u)) return "x";
  if (/(^|\.)youtube\.com|youtu\.be/.test(u)) return "youtube";
  if (/(^|\.)facebook\.com|fb\.me/.test(u)) return "facebook";
  return "web";
}
