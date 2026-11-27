import { cabeceraLlave } from "@/lib/llave-cliente";

const REINTENTOS = 3;
const ESPERA_MS = 800;

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function pedirGestor(
  url: string,
  opciones: RequestInit = {},
): Promise<Response | null> {
  for (let intento = 0; intento <= REINTENTOS; intento++) {
    let res: Response;
    try {
      res = await fetch(url, {
        ...opciones,
        headers: { ...cabeceraLlave(), ...(opciones.headers ?? {}) },
        cache: "no-store",
      });
    } catch {
      if (intento < REINTENTOS) {
        await dormir(ESPERA_MS * (intento + 1));
        continue;
      }
      return new Response(null, { status: 0 });
    }
    if (res.status === 401) return null;

    if ((res.status === 429 || res.status >= 500) && intento < REINTENTOS) {
      const espera = Number(res.headers.get("retry-after") ?? 0);
      const ms =
        Number.isFinite(espera) && espera > 0
          ? Math.min(espera, 60) * 1000
          : ESPERA_MS * (intento + 1);
      await dormir(ms);
      continue;
    }
    return res;
  }
  return new Response(null, { status: 0 });
}

export function falloRed(res: Response | null): boolean {
  return !res || res.status === 0;
}
