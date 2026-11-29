import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";










export const TOPES = {

  imagen: 8 * 1024 * 1024,

  anchoMax: 6000,
  altoMax: 6000,

  audio: 60 * 1024 * 1024,
};



export type ImagenVerificada = {
  tipo: "image/png" | "image/jpeg" | "image/webp";
  ext: ".png" | ".jpg" | ".webp";
  ancho: number;
  alto: number;
};



export function motivoRechazoImagen(datos: Buffer): string {
  if (!datos.length) {
    return "El archivo llegó vacío: elige la imagen de nuevo y vuelve a probar.";
  }
  if (datos.length > TOPES.imagen) {
    return `La imagen pesa ${(datos.length / 1024 / 1024).toFixed(1)} MB: el tope es de 8 MB.`;
  }
  if (esEjecutableDisfrazado(datos)) {
    return "El archivo parece un programa o script disfrazado de imagen, no una imagen.";
  }
  const cabeza = datos.subarray(0, 12);
  if (datos[0] === 0xff && datos[1] === 0xd8) {
    return "El JPG viene incompleto o cortado (la estructura interna no cuadra: re-expórtalo y vuelve a probar).";
  }
  if (datos.subarray(0, 8).equals(PNG_FIRMA)) {
    return "El PNG viene incompleto, cortado o con basura pegada al final (re-guárdalo desde tu editor).";
  }
  if (datos.subarray(0, 4).toString("latin1") === "RIFF" && datos.subarray(8, 12).toString("latin1") === "WEBP") {
    return "El WebP viene incompleto o en un sabor no reconocido (re-alias: los editores suelen guardarlo bien).";
  }
  return `El archivo no empieza como JPG, PNG ni WebP: su firma es "${cabeza.subarray(0, 8).toString("hex")}" — si lo renombraste a mano (.jpg), el contenido sigue siendo otro formato (¿HEIC de iPhone, AVIF, BMP…?). Conviértelo de verdad a JPG, PNG o WebP.`;
}

const PNG_FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);



function verificarPng(datos: Buffer): ImagenVerificada | null {
  if (!datos.subarray(0, 8).equals(PNG_FIRMA)) return null;
  let pos = 8;
  let ancho = 0;
  let alto = 0;
  let ihdrVisto = false;
  while (pos + 12 <= datos.length) {
    const largo = datos.readUInt32BE(pos);
    if (largo > 0x7fffffff || pos + 12 + largo > datos.length) return null;
    const tipo = datos.subarray(pos + 4, pos + 8).toString("latin1");
    if (!/^[a-zA-Z]{4}$/.test(tipo)) return null;
    if (tipo === "IHDR") {
      if (largo !== 13) return null;
      ancho = datos.readUInt32BE(pos + 8);
      alto = datos.readUInt32BE(pos + 12);
      ihdrVisto = true;
    }
    pos += 12 + largo;
    if (tipo === "IEND") {
      return pos === datos.length && ihdrVisto && ancho > 0 && alto > 0
        ? { tipo: "image/png", ext: ".png", ancho, alto }
        : null;
    }
  }
  return null;
}






function verificarJpeg(datos: Buffer): ImagenVerificada | null {
  if (datos.length < 4 || datos[0] !== 0xff || datos[1] !== 0xd8) return null;
  let pos = 2;
  let ancho = 0;
  let alto = 0;
  let enEscaneo = false;
  while (pos + 2 <= datos.length) {
    if (datos[pos] !== 0xff) {
      if (!enEscaneo) return null;

      pos = datos.indexOf(0xff, pos);
      if (pos < 0) return null;
      continue;
    }
    let marca = datos[pos + 1];
    if (marca === 0xff) { pos++; continue; }


    if (enEscaneo) {
      if (marca === 0x00 || (marca >= 0xd0 && marca <= 0xd7) || marca === 0x01) {
        pos += 2;
        continue;
      }
      enEscaneo = false;
    }
    if (marca === 0xd9) {
      return pos + 2 === datos.length && ancho > 0 && alto > 0
        ? { tipo: "image/jpeg", ext: ".jpg", ancho, alto }
        : null;
    }

    if (marca === 0xd8 || (marca >= 0xd0 && marca <= 0xd7) || marca === 0x01) {
      pos += 2;
      continue;
    }
    if (pos + 4 > datos.length) return null;
    const largo = datos.readUInt16BE(pos + 2);
    if (largo < 2 || pos + 2 + largo > datos.length) return null;

    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
      if (largo >= 7) {
        alto = datos.readUInt16BE(pos + 5);
        ancho = datos.readUInt16BE(pos + 7);
      }
    }
    pos += 2 + largo;
    if (marca === 0xda) enEscaneo = true;
  }
  return null;
}







function verificarWebp(datos: Buffer): ImagenVerificada | null {
  if (datos.length < 30) return null;
  if (datos.subarray(0, 4).toString("latin1") !== "RIFF") return null;
  if (datos.subarray(8, 12).toString("latin1") !== "WEBP") return null;


  const largoContenedor = datos.readUInt32LE(4);
  const totalEsperado = 8 + largoContenedor;
  if (totalEsperado !== datos.length && totalEsperado + 1 !== datos.length) return null;
  const formato = datos.subarray(12, 16).toString("latin1");
  if (formato === "VP8X") {
    const ancho = 1 + ((datos[24] | (datos[25] << 8) | (datos[26] << 16)) & 0xffffff);
    const alto = 1 + ((datos[27] | (datos[28] << 8) | (datos[29] << 16)) & 0xffffff);
    if (ancho <= 0 || alto <= 0) return null;
    return { tipo: "image/webp", ext: ".webp", ancho, alto };
  }
  if (formato === "VP8 ") {


    const largoChunk = datos.readUInt32LE(16);
    if (12 + 8 + largoChunk > datos.length) return null;
    if ((datos[20] & 1) !== 0) return null;
    if (datos.subarray(23, 26).toString("hex") !== "9d012a") return null;
    const ancho = datos.readUInt16LE(26) & 0x3fff;
    const alto = datos.readUInt16LE(28) & 0x3fff;
    if (ancho <= 0 || alto <= 0) return null;
    return { tipo: "image/webp", ext: ".webp", ancho, alto };
  }
  if (formato === "VP8L") {


    const largoChunk = datos.readUInt32LE(16);
    if (12 + 8 + largoChunk > datos.length) return null;
    if (datos[20] !== 0x2f) return null;
    const b = datos[21] | (datos[22] << 8) | (datos[23] << 16) | (datos[24] << 24);
    const ancho = (b & 0x3fff) + 1;
    const alto = ((b >> 14) & 0x3fff) + 1;
    if (ancho <= 0 || alto <= 0) return null;
    return { tipo: "image/webp", ext: ".webp", ancho, alto };
  }
  return null;
}



export function esImagenValida(datos: Buffer): ImagenVerificada | null {
  if (datos.length > TOPES.imagen) return null;
  if (esEjecutableDisfrazado(datos)) return null;
  let imagen: ImagenVerificada | null = null;
  if (datos.subarray(0, 8).equals(PNG_FIRMA)) imagen = verificarPng(datos);
  else if (datos[0] === 0xff && datos[1] === 0xd8) imagen = verificarJpeg(datos);
  else if (
    datos.subarray(0, 4).toString("latin1") === "RIFF" &&
    datos.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    imagen = verificarWebp(datos);
  } else return null;
  if (!imagen) return null;
  if (imagen.ancho > TOPES.anchoMax || imagen.alto > TOPES.altoMax) return null;
  return imagen;
}



export type AudioVerificado = { tipo: string; ext: string };



export function esAudioValido(datos: Buffer): AudioVerificado | null {
  if (!datos.length || datos.length > TOPES.audio) return null;
  const cuatro = datos.subarray(0, 4).toString("hex");

  if (cuatro === "52494646" && datos.subarray(8, 12).toString("latin1") === "WAVE") {
    return { tipo: "audio/wav", ext: ".wav" };
  }

  if (datos.subarray(4, 8).toString("latin1") === "ftyp") {
    return { tipo: "audio/mp4", ext: ".m4a" };
  }

  if (cuatro.startsWith("494433")) {
    return { tipo: "audio/mpeg", ext: ".mp3" };
  }

  if (cuatro.startsWith("fffb") || cuatro.startsWith("fff3") || cuatro.startsWith("fff2")) {
    return { tipo: "audio/mpeg", ext: ".mp3" };
  }

  if (cuatro === "4f676753") {
    return { tipo: "audio/ogg", ext: ".ogg" };
  }

  if (datos.subarray(0, 4).toString("latin1") === "fLaC") {
    return { tipo: "audio/flac", ext: ".flac" };
  }
  return null;
}



const PATRONES_MALOS = [
  Buffer.from("MZ", "latin1"),
  Buffer.from("\x7fELF", "latin1"),
  Buffer.from("#!", "latin1"),
  Buffer.from("<?php", "latin1"),
];


export function esEjecutableDisfrazado(datos: Buffer): boolean {
  for (const patron of PATRONES_MALOS) {
    if (datos.length >= patron.length && datos.subarray(0, patron.length).equals(patron)) {
      return true;
    }
  }

  if (datos.subarray(0, 256).toString("latin1").toLowerCase().includes("<script")) {
    return true;
  }
  if (datos.subarray(0, 256).toString("latin1").toLowerCase().startsWith("<svg")) {
    return true;
  }
  if (datos.subarray(0, 256).toString("latin1").toLowerCase().startsWith("<!doctype")) {
    return true;
  }
  return false;
}



const intentosSubida = new Map<string, { n: number; desde: number }>();
const VENTANA_MS = 5 * 60 * 1000;
const MAX_SUBIDAS = 30;


export function subidaPermitida(llave: string): boolean {
  const marca = intentosSubida.get(llave);
  if (!marca) return true;
  if (Date.now() - marca.desde > VENTANA_MS) return true;
  return marca.n < MAX_SUBIDAS;
}


export function registrarSubida(llave: string): void {
  const marca = intentosSubida.get(llave);
  if (!marca || Date.now() - marca.desde > VENTANA_MS) {
    intentosSubida.set(llave, { n: 1, desde: Date.now() });
    return;
  }
  marca.n += 1;
}


export function llaveSubida(quien: { id?: string } | null, ip: string): string {
  return quien?.id ?? `ip:${ip}`;
}


export function limpiarTopesSubida(): void {
  intentosSubida.clear();
}





export function nombreServidor(prefijo: string, ext: string): string {
  const id = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  return `${prefijo}${id}${ext}`;
}





export async function leerJsonChico(req: Request, tope = 64 * 1024): Promise<unknown | null> {
  const anuncio = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(anuncio) && anuncio > tope) return null;
  const texto = await req.text();
  if (texto.length > tope) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}






export async function guardarCuerpoCrudo(
  req: Request,
  rutaTemporal: string,
  topeBytes: number,
): Promise<boolean | null> {
  if (!req.body) return false;


  const fdCuerpo = fs.openSync(rutaTemporal, "w");
  const escritor = fs.createWriteStream(rutaTemporal, { fd: fdCuerpo });
  let escritos = 0;
  try {
    const lector = req.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (!value?.length) continue;
      escritos += value.length;
      if (escritos > topeBytes) {
        await lector.cancel().catch(() => undefined);
        await new Promise<void>((r) => escritor.end(r));
        fs.rmSync(rutaTemporal, { force: true });
        return null;
      }
      if (!escritor.write(Buffer.from(value))) {
        await new Promise<void>((r) => escritor.once("drain", r));
      }
    }
    await new Promise<void>((r) => escritor.end(r));
    return escritos > 0;
  } catch (error) {
    escritor.destroy();
    fs.rmSync(rutaTemporal, { force: true });
    throw error;
  }
}








export async function extraerArchivoMultipart(
  req: Request,
  rutaTemporal: string,
  topeBytes: number,
): Promise<{ nombre: string; tipo: string } | null> {
  const tipoContenido = req.headers.get("content-type") ?? "";
  const limite = /boundary=(?:"([^"]+)"|([^;,\s]+))/i.exec(tipoContenido);
  const boundary = limite?.[1] ?? limite?.[2];
  if (!boundary) return null;

  const marco = Buffer.from(`--${boundary}`);
  const fdExtraer = fs.openSync(rutaTemporal, "w");
  const escritor = fs.createWriteStream(rutaTemporal, { fd: fdExtraer });
  let nombre = "";
  let tipo = "";


  let buffer = Buffer.alloc(0);
  let enDatos = false;
  let terminado = false;

  const buscar = (dentro: Buffer, que: Buffer, desde: number): number => dentro.indexOf(que, desde);

  try {
    const lector = req.body!.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (!value?.length) continue;
      buffer = Buffer.concat([buffer, Buffer.from(value)]);

      if (!enDatos) {
        const finCabeceras = buscar(buffer, Buffer.from("\r\n\r\n"), 0);
        if (finCabeceras >= 0) {
          const cabeceras = buffer.subarray(0, finCabeceras).toString("utf8");
          const coincidenciaNombre = /filename="([^"]*)"/i.exec(cabeceras);
          const coincidenciaTipo = /content-type:\s*([^\r\n;]+)/i.exec(cabeceras);
          nombre = coincidenciaNombre?.[1] ?? "";
          tipo = coincidenciaTipo?.[1].trim() ?? "";
          buffer = buffer.subarray(finCabeceras + 4);
          enDatos = true;
          if (!coincidenciaNombre) {

            terminado = true;
            break;
          }
        }
      }
      if (enDatos && !terminado) {

        for (;;) {
          const pos = buscar(buffer, marco, 0);
          if (pos < 0) {


            const retener = Math.max(0, marco.length - 1);
            const escribir = buffer.length - retener;
            if (escritor.bytesWritten + escribir > topeBytes) {
              await lector.cancel().catch(() => undefined);
              throw new Error("El archivo es demasiado grande.");
            }
            if (escribir > 0) {
              if (!escritor.write(buffer.subarray(0, escribir))) {
                await new Promise<void>((r) => escritor.once("drain", r));
              }
            }
            buffer = buffer.subarray(escribir);
            break;
          }

          const final = pos - 2;
          const escribir = Math.max(0, final);
          if (escritor.bytesWritten + escribir > topeBytes) {
            await lector.cancel().catch(() => undefined);
            throw new Error("El archivo es demasiado grande.");
          }
          if (escribir > 0) escritor.write(buffer.subarray(0, escribir));
          buffer = Buffer.alloc(0);
          terminado = true;
          break;
        }
      }
    }
    await new Promise<void>((r) => escritor.end(r));
    if (!terminado || !enDatos || escritor.bytesWritten === 0) {
      fs.rmSync(rutaTemporal, { force: true });
      return null;
    }
    return { nombre, tipo };
  } catch (error) {
    escritor.destroy();
    fs.rmSync(rutaTemporal, { force: true });
    throw error;
  }
}





export function topeAnunciado(req: Request, topeBytes: number): number | null {
  const anuncio = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(anuncio) && anuncio > topeBytes) return anuncio;
  return null;
}






export async function primerArchivoChico(
  req: Request,
  topeBytes: number,
  maximoEnMemoria = 8 * 1024 * 1024,
): Promise<Buffer | null | "grande"> {
  const tipoContenido = req.headers.get("content-type") ?? "";
  if (!tipoContenido.toLowerCase().includes("multipart/form-data")) return null;


  if (topeAnunciado(req, topeBytes + 64 * 1024) !== null) return "grande";

  fs.mkdirSync(path.join(process.cwd(), "media", "tmp"), { recursive: true });
  const rutaTemporal = path.join(
    process.cwd(), "media", "tmp",
    `subida-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}.tmp`,
  );
  try {
    const extraido = await extraerArchivoMultipart(req, rutaTemporal, topeBytes);
    if (!extraido) return null;
    const { size } = fs.statSync(rutaTemporal);
    if (size > maximoEnMemoria) {


      fs.rmSync(rutaTemporal, { force: true });
      return "grande";
    }
    const datos = fs.readFileSync(rutaTemporal);
    fs.rmSync(rutaTemporal, { force: true });
    return datos;
  } catch {
    return "grande";
  } finally {
    fs.rmSync(rutaTemporal, { force: true });
  }
}






export async function todosArchivosMultipart(
  req: Request,
  topePorArchivo: number,
  maximoArchivos = 12,
): Promise<{ ruta: string; nombre: string }[] | null | "grande"> {
  const tipoContenido = req.headers.get("content-type") ?? "";
  if (!tipoContenido.toLowerCase().includes("multipart/form-data")) return null;
  const limite = /boundary=(?:"([^"]+)"|([^;,\s]+))/i.exec(tipoContenido);
  const boundary = limite?.[1] ?? limite?.[2];
  if (!boundary) return null;


  const topeTotal = topePorArchivo * maximoArchivos + 512 * 1024;
  if (topeAnunciado(req, topeTotal) !== null) return "grande";

  const dirTmp = path.join(process.cwd(), "media", "tmp");
  fs.mkdirSync(dirTmp, { recursive: true });
  const cierre = Buffer.from(`--${boundary}`);
  const temporales: { ruta: string; nombre: string }[] = [];


  let buffer = Buffer.alloc(0);
  let enDatos = false;
  let esArchivo = false;
  let escritor: fs.WriteStream | null = null;
  let rechazado = false;

  const nuevaTemporal = () =>
    path.join(
      dirTmp,
      `subida-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}-${temporales.length}.tmp`,
    );
  const limpiar = () => {
    escritor?.destroy();
    for (const t of temporales) fs.rmSync(t.ruta, { force: true });
  };

  try {
    const lector = req.body!.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (!value?.length) continue;
      buffer = Buffer.concat([buffer, Buffer.from(value)]);


      for (;;) {
        if (!enDatos) {
          const finCab = buffer.indexOf("\r\n\r\n");
          if (finCab < 0) {
            if (buffer.length > 64 * 1024) throw new Error("cuerpo malformado");
            break;
          }
          const cabeceras = buffer.subarray(0, finCab).toString("utf8");
          esArchivo = /filename="/i.test(cabeceras);
          if (esArchivo) {
            if (temporales.length >= maximoArchivos) {
              rechazado = true;
              break;
            }
            // El nombre que el navegador mandó para el archivo: sin él, una
            // canción sin etiquetas queda titulada como el archivo temporal.
            const nombreOriginal =
              /filename="((?:[^"\\]|\\.)*)"/i.exec(cabeceras)?.[1] ?? "";
            const rutaTemp = nuevaTemporal();
            escritor = fs.createWriteStream(rutaTemp, { fd: fs.openSync(rutaTemp, "w") });
            temporales.push({ ruta: rutaTemp, nombre: nombreOriginal });
          }
          buffer = buffer.subarray(finCab + 4);
          enDatos = true;
          continue;
        }

        const pos = buffer.indexOf(cierre);
        if (pos < 0) {

          const seguro = Math.max(0, buffer.length - (cierre.length + 8));
          if (esArchivo && escritor) {
            if (escritor.bytesWritten + seguro > topePorArchivo) {
              rechazado = true;
              break;
            }
            const activo = escritor;
            if (seguro > 0 && !activo.write(buffer.subarray(0, seguro))) {
              await new Promise<void>((r) => activo.once("drain", r));
            }
          }
          buffer = buffer.subarray(seguro);
          break;
        }
        const final = Math.max(0, pos - 2);
        if (esArchivo && escritor) {
          if (escritor.bytesWritten + final > topePorArchivo) {
            rechazado = true;
            break;
          }
          if (final > 0) escritor.write(buffer.subarray(0, final));
          const cerrar = escritor;
          await new Promise<void>((r) => cerrar.end(r));
          escritor = null;
        }
        buffer = buffer.subarray(pos);
        enDatos = false;
        esArchivo = false;
      }
      if (rechazado) break;
    }
    const abierto = escritor;
    if (rechazado) {
      await lector.cancel().catch(() => undefined);
      if (abierto) await new Promise<void>((r) => abierto.end(r));
      limpiar();
      return "grande";
    }
    if (abierto) await new Promise<void>((r) => abierto.end(r));



    if (!temporales.length) return null;
    return temporales;
  } catch (error) {
    limpiar();
    throw error;
  }
}









export function nombrePlanoSeguro(ruta: string, prefijo: string): string {
  if (!ruta.startsWith(`${prefijo}/`)) return "";
  const resto = ruta.slice(prefijo.length + 1);
  if (!resto || resto.includes("/") || resto.includes("\\") || resto.includes("\0")) {
    return "";
  }
  const base = path.basename(resto);
  if (base === "." || base === "..") return "";
  return base;
}
