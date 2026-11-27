import { RADIO_CONFIG, apiConectada } from "./radio-config";

const cacheLetras = new Map<
  string,
  Promise<{ lineas: string[] | null; instrumental: boolean }>
>();

export let versionLetras = 0;
export const oyentesLetras = new Set<(version: number) => void>();

export function invalidarLetras(): void {
  cacheLetras.clear();
  versionLetras += 1;
  for (const oyente of oyentesLetras) oyente(versionLetras);
}

export function pedirLetra(
  id: string,
): Promise<{ lineas: string[] | null; instrumental: boolean }> {
  if (!apiConectada())
    return Promise.resolve({ lineas: null, instrumental: false });
  let promesa = cacheLetras.get(id);
  if (!promesa) {
    const ctrl = new AbortController();
    const fuera = setTimeout(() => ctrl.abort(), RADIO_CONFIG.letraFueraMs);
    promesa = fetch(
      `${RADIO_CONFIG.apiBase}/tracks/${encodeURIComponent(id)}/lyrics`,
      { signal: ctrl.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: { lyrics?: unknown; instrumental?: unknown } | null,
        ): { lineas: string[] | null; instrumental: boolean } => {
          if (json?.instrumental === true)
            return { lineas: null, instrumental: true };
          return {
            lineas:
              json && typeof json.lyrics === "string" && json.lyrics.trim()
                ? json.lyrics.split(/\r?\n/)
                : null,
            instrumental: false,
          };
        },
      )
      .catch(() => {
        cacheLetras.delete(id);
        return { lineas: null, instrumental: false };
      })
      .finally(() => clearTimeout(fuera));
    cacheLetras.set(id, promesa);
  }
  return promesa;
}

