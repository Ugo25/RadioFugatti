import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";

const raiz = process.cwd();
const servidor = path.join(raiz, ".next", "standalone", "server.js");

if (!existsSync(servidor)) {
  console.error("Falta el build: corre `npm run build` antes de `npm start`.");
  process.exit(1);
}

const archivo = path.join(raiz, ".env.local");
const delArchivo = {};
if (existsSync(archivo)) {
  for (const linea of readFileSync(archivo, "utf8").split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith("#")) continue;
    const igual = limpia.indexOf("=");
    if (igual < 1) continue;
    const clave = limpia.slice(0, igual).trim();
    const valor = limpia
      .slice(igual + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (!(clave in process.env)) delArchivo[clave] = valor;
  }
}

const TRUSTED_PROXY =
  process.env.TRUSTED_PROXY ?? delArchivo.TRUSTED_PROXY ?? "";

mkdirSync(path.join(raiz, "media"), { recursive: true });

const tmp = path.join(raiz, "media", "tmp");
if (existsSync(tmp)) {
  const haceUnaHora = Date.now() - 60 * 60 * 1000;
  for (const nombre of readdirSync(tmp)) {
    const ruta = path.join(tmp, nombre);
    try {
      if (statSync(ruta).mtimeMs < haceUnaHora) {
        rmSync(ruta, { recursive: true, force: true });
      }
    } catch {}
  }
}
mkdirSync(tmp, { recursive: true });

if (
  TRUSTED_PROXY === "cloudflare" &&
  !("HOSTNAME" in delArchivo) &&
  !("HOSTNAME" in process.env)
) {
  delArchivo.HOSTNAME = "127.0.0.1";
}

const hijo = spawn(process.execPath, [servidor], {
  stdio: "inherit",
  cwd: raiz,
  env: { ...delArchivo, ...process.env, NODE_ENV: "production" },
});
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
