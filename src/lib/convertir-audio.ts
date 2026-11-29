import {
  spawn,
  type ChildProcessByStdio,
} from "node:child_process";
import type { Readable } from "node:stream";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

export const BITRATE_KBPS = 160;
const TIEMPO_MAXIMO_MS = 3 * 60 * 1000;

let rutaCache: string | null | undefined;

function esEjecutable(ruta: string): boolean {
  try {
    fs.accessSync(ruta, fs.constants.X_OK);
    return fs.statSync(ruta).isFile();
  } catch {
    return false;
  }
}

export function rutaFfmpeg(): string | null {
  if (rutaCache !== undefined) return rutaCache;

  const candidatas: string[] = [];
  if (process.env.FFMPEG_PATH) candidatas.push(process.env.FFMPEG_PATH);

  try {
    const req = createRequire(path.join(process.cwd(), "package.json"));
    const ruta = req("ffmpeg-static");
    if (typeof ruta === "string") candidatas.push(ruta);
  } catch {}

  const binario = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  candidatas.push(
    path.join(process.cwd(), "node_modules", "ffmpeg-static", binario),
  );

  for (const ruta of candidatas) {
    if (esEjecutable(ruta)) {
      rutaCache = ruta;
      return ruta;
    }
  }

  rutaCache = "ffmpeg";
  return rutaCache;
}

export function convertirAMp3(
  entrada: string,
  salida: string,
): Promise<boolean> {
  const ffmpeg = rutaFfmpeg();
  if (!ffmpeg) return Promise.resolve(false);

  const args = [
    "-nostdin",
    "-y",
    "-v",
    "error",
    "-i",
    entrada,
    "-map",
    "0:a:0",
    "-vn",
    "-map_metadata",
    "0",
    "-id3v2_version",
    "3",
    "-codec:a",
    "libmp3lame",
    "-b:a",
    `${BITRATE_KBPS}k`,
    "-ar",
    "44100",
    "-ac",
    "2",
    "-f",
    "mp3",
    salida,
  ];

  return new Promise((resolve) => {
    let terminado = false;
    const fin = (ok: boolean) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      if (!ok) {
        try {
          fs.rmSync(salida, { force: true });
        } catch {}
      }
      resolve(ok);
    };

    let hijo: ChildProcessByStdio<null, null, Readable>;
    try {
      hijo = spawn(
        /*turbopackIgnore: true*/ ffmpeg,
        args,
        { stdio: ["ignore", "ignore", "pipe"] },
      );
    } catch (error) {
      console.warn("[convertir-audio] no se pudo lanzar ffmpeg:", error);
      resolve(false);
      return;
    }

    const reloj = setTimeout(() => {
      hijo.kill("SIGKILL");
      console.warn("[convertir-audio] ffmpeg tardó demasiado, se cancela");
      fin(false);
    }, TIEMPO_MAXIMO_MS);

    let errores = "";
    hijo.stderr?.on("data", (trozo: Buffer) => {
      if (errores.length < 2000) errores += trozo.toString();
    });
    hijo.on("error", (error) => {
      console.warn("[convertir-audio] ffmpeg no disponible:", error.message);
      fin(false);
    });
    hijo.on("close", (codigo) => {
      if (codigo !== 0) {
        console.warn(
          `[convertir-audio] ffmpeg terminó con código ${codigo}: ${errores.trim()}`,
        );
        fin(false);
        return;
      }
      try {
        fin(fs.statSync(salida).size > 0);
      } catch {
        fin(false);
      }
    });
  });
}
