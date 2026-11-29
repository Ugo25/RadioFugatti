// Convierte las canciones que YA están en la biblioteca a MP3 CBR 160 kbps
// (el mismo formato que ahora aplica la web al subir).
//
//   1. Detén la radio (npm start / pm2 stop ...).
//   2. node scripts/convertir-biblioteca.mjs --probar    (solo muestra qué haría)
//   3. node scripts/convertir-biblioteca.mjs             (convierte)
//   4. Arranca la radio otra vez.
//
// - Los archivos originales NO se borran: se mueven a media/biblioteca-originales/
//   (bórralos cuando compruebes que todo suena bien).
// - Es repetible: las canciones ya convertidas se registran y se saltan.
// - Se conservan título/artista/álbum y las portadas ya extraídas; solo se
//   quita la portada incrustada dentro del MP3.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { parseFile } from "music-metadata";

const BITRATE_KBPS = 160;
const raiz = process.cwd();
const media = path.join(raiz, "media");
const dirBiblioteca = path.join(media, "biblioteca");
const dirOriginales = path.join(media, "biblioteca-originales");
const dirTmp = path.join(media, "tmp");
const registro = path.join(dirOriginales, "convertidas.json");
const soloProbar = process.argv.includes("--probar");

function buscarFfmpeg() {
  const candidatas = [];
  if (process.env.FFMPEG_PATH) candidatas.push(process.env.FFMPEG_PATH);
  try {
    const req = createRequire(path.join(raiz, "package.json"));
    const ruta = req("ffmpeg-static");
    if (typeof ruta === "string") candidatas.push(ruta);
  } catch {}
  for (const ruta of candidatas) {
    if (fs.existsSync(ruta)) return ruta;
  }
  return "ffmpeg";
}

const ffmpeg = buscarFfmpeg();
const prueba = spawnSync(ffmpeg, ["-version"], { stdio: "ignore" });
if (prueba.error || prueba.status !== 0) {
  console.error(
    "No encuentro ffmpeg. Corre `npm install` en la carpeta del proyecto " +
      "(instala ffmpeg-static) o define FFMPEG_PATH.",
  );
  process.exit(1);
}

const archivoDb = path.join(media, "radio.db");
if (!fs.existsSync(archivoDb)) {
  console.error(`No existe ${archivoDb}. Corre el script desde la carpeta del proyecto.`);
  process.exit(1);
}

const db = new DatabaseSync(archivoDb);
db.exec("PRAGMA busy_timeout = 5000");

const filas = db
  .prepare("SELECT id, archivo, tamanoBytes FROM canciones ORDER BY subidoISO")
  .all();

fs.mkdirSync(dirOriginales, { recursive: true });
fs.mkdirSync(dirTmp, { recursive: true });
let hechas = new Set();
try {
  hechas = new Set(JSON.parse(fs.readFileSync(registro, "utf8")));
} catch {}

const pendientes = filas.filter((f) => !hechas.has(f.id));
console.log(
  `${filas.length} canciones en la biblioteca, ${pendientes.length} por convertir.`,
);
if (soloProbar) {
  for (const f of pendientes) {
    console.log(`  - ${f.archivo} (${(f.tamanoBytes / 1048576).toFixed(1)} MB)`);
  }
  console.log("\n(--probar: no se cambió nada)");
  process.exit(0);
}

function mover(origen, destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  try {
    fs.renameSync(origen, destino);
  } catch {
    fs.copyFileSync(origen, destino);
    fs.rmSync(origen, { force: true });
  }
}

const actualizar = db.prepare(
  "UPDATE canciones SET archivo = ?, tamanoBytes = ?, duracionSeg = ?, duracionMs = ?, huella = ? WHERE id = ?",
);

let convertidas = 0;
let fallidas = 0;
let antes = 0;
let despues = 0;

for (const [i, f] of pendientes.entries()) {
  const etiqueta = `[${i + 1}/${pendientes.length}] ${f.archivo}`;
  const rutaVieja = path.join(dirBiblioteca, f.archivo);
  if (!fs.existsSync(rutaVieja)) {
    console.warn(`${etiqueta}: no está en disco, se salta`);
    fallidas++;
    continue;
  }

  const ext = path.extname(f.archivo);
  const archivoNuevo = f.archivo.slice(0, f.archivo.length - ext.length) + ".mp3";
  const rutaNueva = path.join(dirBiblioteca, archivoNuevo);
  if (archivoNuevo !== f.archivo && fs.existsSync(rutaNueva)) {
    console.warn(`${etiqueta}: ya existe ${archivoNuevo}, se salta`);
    fallidas++;
    continue;
  }

  const tmpSalida = path.join(dirTmp, `conv-${f.id}.mp3`);
  const r = spawnSync(
    ffmpeg,
    [
      "-nostdin", "-y", "-v", "error",
      "-i", rutaVieja,
      "-map", "0:a:0", "-vn",
      "-map_metadata", "0", "-id3v2_version", "3",
      "-codec:a", "libmp3lame", "-b:a", `${BITRATE_KBPS}k`,
      "-ar", "44100", "-ac", "2",
      "-f", "mp3", tmpSalida,
    ],
    { encoding: "utf8", timeout: 3 * 60 * 1000 },
  );
  if (r.status !== 0 || !fs.existsSync(tmpSalida) || fs.statSync(tmpSalida).size === 0) {
    console.warn(`${etiqueta}: falló la conversión, queda como estaba. ${(r.stderr || "").trim().slice(0, 200)}`);
    fs.rmSync(tmpSalida, { force: true });
    fallidas++;
    continue;
  }

  let duracionSeg = 0;
  let duracionMs = 0;
  try {
    const meta = await parseFile(tmpSalida, { duration: true });
    duracionMs = Math.round((meta.format.duration ?? 0) * 1000);
    duracionSeg = Math.round(duracionMs / 1000);
  } catch {}
  if (duracionSeg <= 0) {
    console.warn(`${etiqueta}: el resultado no tiene duración válida, se salta`);
    fs.rmSync(tmpSalida, { force: true });
    fallidas++;
    continue;
  }

  const datos = fs.readFileSync(tmpSalida);
  const huella = crypto.createHash("sha256").update(datos).digest("hex");
  const tamano = datos.length;

  try {
    // 1) el original se aparta; 2) entra el convertido; 3) se actualiza la base
    mover(rutaVieja, path.join(dirOriginales, f.archivo));
    mover(tmpSalida, rutaNueva);
    actualizar.run(archivoNuevo, tamano, duracionSeg, duracionMs, huella, f.id);
  } catch (error) {
    console.error(`${etiqueta}: error al reemplazar (${error.message}). Revisa ${dirOriginales}`);
    fallidas++;
    continue;
  }

  hechas.add(f.id);
  fs.writeFileSync(registro, JSON.stringify([...hechas]));
  antes += f.tamanoBytes;
  despues += tamano;
  convertidas++;
  console.log(
    `${etiqueta} → ${archivoNuevo}  (${(f.tamanoBytes / 1048576).toFixed(1)} MB → ${(tamano / 1048576).toFixed(1)} MB)`,
  );
}

if (convertidas > 0) {
  try {
    db.exec("UPDATE sello_biblioteca SET sello = sello + 1 WHERE id = 1");
  } catch {}
}

console.log(
  `\nListo: ${convertidas} convertidas, ${fallidas} con problemas. ` +
    `${(antes / 1048576).toFixed(0)} MB → ${(despues / 1048576).toFixed(0)} MB.`,
);
console.log(`Originales guardados en: ${dirOriginales}`);
