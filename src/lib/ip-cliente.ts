export const IP_SIN_CONFIANZA = "local";

function esIPv4(texto: string): boolean {
  const partes = texto.split(".");
  if (partes.length !== 4) return false;
  return partes.every((p) => {
    if (!/^\d{1,3}$/.test(p)) return false;
    if (p.length > 1 && p.startsWith("0")) return false;
    return Number(p) <= 255;
  });
}

function esIPv6(texto: string): boolean {
  if (!texto.includes(":")) return false;
  if (/[^0-9a-fA-F:.]/.test(texto)) return false;

  const dobles = texto.split("::");
  if (dobles.length > 2) return false;
  if (texto.startsWith(":::") || texto.endsWith(":::")) return false;

  if (dobles.length === 1) {
    return texto.split(":").length === 8;
  }

  let ladoIzq = dobles[0] ? dobles[0].split(":") : [];
  let ladoDer = dobles[1] ? dobles[1].split(":") : [];
  if (ladoIzq.includes("") || ladoDer.includes("")) return false;

  if (ladoDer.length > 0 && ladoDer[ladoDer.length - 1].includes(".")) {
    if (!esIPv4(ladoDer[ladoDer.length - 1])) return false;
    ladoDer = [...ladoDer.slice(0, -1), "0", "0", "0", "0"];
  }

  const grupos = [...ladoIzq, ...ladoDer];
  if (grupos.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return false;
  return grupos.length <= 7;
}

export function esIpValida(texto: string): boolean {
  return esIPv4(texto) || esIPv6(texto);
}

function limpiarCorchetes(crudo: string): string {
  return crudo.trim().replace(/^\[/, "").replace(/\]$/, "").toLowerCase();
}

function normalizar(crudo: string | null): string | null {
  if (!crudo) return null;
  const limpio = limpiarCorchetes(crudo);
  return esIpValida(limpio) ? limpio : null;
}

export function ipCliente(req: { headers: Headers }): string {
  const modo = process.env.TRUSTED_PROXY;

  if (modo === "cloudflare") {
    return normalizar(req.headers.get("cf-connecting-ip")) ?? IP_SIN_CONFIANZA;
  }

  if (modo === "1") {
    const reenviada = req.headers.get("x-forwarded-for");
    if (reenviada) {
      for (const parte of reenviada.split(",")) {
        const ip = normalizar(parte);
        if (ip) return ip;
      }
    }
    return normalizar(req.headers.get("x-real-ip")) ?? IP_SIN_CONFIANZA;
  }

  return IP_SIN_CONFIANZA;
}
