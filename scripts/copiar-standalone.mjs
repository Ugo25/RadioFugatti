import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const raiz = process.cwd();
const standalone = path.join(raiz, ".next", "standalone");

if (!existsSync(standalone)) {
  console.error("No existe .next/standalone — corre `next build` primero.");
  process.exit(1);
}





const imgSharp = path.join(standalone, "node_modules", "@img");
if (existsSync(imgSharp)) {
  rmSync(imgSharp, { recursive: true, force: true });
  console.log("Binarios de sharp (@img) fuera del standalone: no se usan.");
}
const sharpDirecto = path.join(standalone, "node_modules", "sharp");
if (existsSync(sharpDirecto)) {
  rmSync(sharpDirecto, { recursive: true, force: true });
}

const requerirDesdeProyecto = createRequire(path.join(raiz, "package.json"));
const carpetaFfmpeg = path.dirname(
  requerirDesdeProyecto.resolve("ffmpeg-static"),
);
const binarioFfmpeg = requerirDesdeProyecto("ffmpeg-static");
if (typeof binarioFfmpeg === "string" && existsSync(binarioFfmpeg)) {
  const destinoFfmpeg = path.join(standalone, "node_modules", "ffmpeg-static");
  mkdirSync(path.dirname(destinoFfmpeg), { recursive: true });
  cpSync(carpetaFfmpeg, destinoFfmpeg, { recursive: true });
  const destinoBinario = path.join(
    destinoFfmpeg,
    path.basename(binarioFfmpeg),
  );
  if (path.resolve(binarioFfmpeg) !== path.resolve(destinoBinario)) {
    cpSync(binarioFfmpeg, destinoBinario);
  }
  console.log("FFmpeg estático incluido en el standalone.");
}


cpSync(path.join(raiz, ".next", "static"), path.join(standalone, ".next", "static"), {
  recursive: true,
});
if (existsSync(path.join(raiz, "public"))) {
  cpSync(path.join(raiz, "public"), path.join(standalone, "public"), { recursive: true });
}










const servidor = path.join(standalone, "server.js");
const MARCA = "                                  ";
const cargador = `${MARCA}
const fs = require("fs");
try {
  const lineas = fs.readFileSync(__dirname + "/../../.env.local", "utf8").split(/\\r?\\n/);
  for (const linea of lineas) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith("#")) continue;
    const igual = limpia.indexOf("=");
    if (igual < 1) continue;
    const clave = limpia.slice(0, igual).trim();

    process.env[clave] = limpia.slice(igual + 1).trim().replace(/^["']|["']$/g, "");
  }
} catch {}
`;
{
  const actual = readFileSync(servidor, "utf8");
  if (!actual.includes(MARCA)) {
    writeFileSync(servidor, cargador + actual);
    console.log("server.js: parche de .env.local aplicado (arranque directo también lo carga).");
  }
}









const destinoMedia = path.join(standalone, "media");
mkdirSync(path.join(raiz, "media"), { recursive: true });
try {
  lstatSync(destinoMedia);
  rmSync(destinoMedia, { recursive: true, force: true });
} catch {}
try {
  symlinkSync(path.join(raiz, "media"), destinoMedia, "junction");
} catch {
  cpSync(path.join(raiz, "media"), destinoMedia, { recursive: true });
  console.log("Aviso: media/ se copió (el sistema no soporta enlaces).");
}







const destinoRespaldos = path.join(standalone, "respaldos");
mkdirSync(path.join(raiz, "respaldos"), { recursive: true });
try {
  lstatSync(destinoRespaldos);
  rmSync(destinoRespaldos, { recursive: true, force: true });
} catch {}
try {
  symlinkSync(path.join(raiz, "respaldos"), destinoRespaldos, "junction");
} catch {
  cpSync(path.join(raiz, "respaldos"), destinoRespaldos, { recursive: true });
  console.log("Aviso: respaldos/ se copió (el sistema no soporta enlaces).");
}

console.log("Standalone listo: .next/standalone");
