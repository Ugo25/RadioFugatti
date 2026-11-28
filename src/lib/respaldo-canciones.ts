import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { nombrePlanoSeguro } from "./subidas";
import {
  strToU8,
  Unzip,
  UnzipInflate,
  UnzipPassThrough,
  Zip,
  ZipPassThrough,
} from "fflate";
import {
  DIR_BIBLIOTECA,
  TAMANO_MAXIMO,
  adoptarArchivoDeRespaldo,
  archivosAudioEnDisco,
  esArchivoAudio,
  escribirBiblioteca,
  huellaDeCancion,
  leerBiblioteca,
  type CancionBiblioteca,
} from "./biblioteca";
import { reclamarLetrasPendientes } from "./letras-pendientes";

export const DIR_TMP = path.join(process.cwd(), "media", "tmp");
const FORMATO_CANCIONES = 1;
const TROZO_LECTURA = 512 * 1024;
const COLA_MAXIMA = 4 * 1024 * 1024;
const MAX_ENTRADAS = 10_000;

export function parteBytes(): number {
  const mb = Number(process.env.RESPALDO_CANCIONES_PARTE_MB);
  if (!Number.isFinite(mb) || mb < 60) {
    // Detrás de Cloudflare las partes tienen que poder volver a subirse por
    // HTTP: se quedan debajo del tope de subida del túnel (~100 MB).
    return detrasDeCloudflare() ? TOPE_SUBIDA_CLOUDFLARE : 500 * 1024 * 1024;
  }
  return Math.min(mb, 512 * 1024) * 1024 * 1024;
}

export function respaldoMaxBytes(): number {
  const mb = Number(process.env.RESPALDO_MAX_MB);
  if (!Number.isFinite(mb) || mb < 1) return 2048 * 1024 * 1024;
  return Math.min(mb, 1024 * 1024) * 1024 * 1024;
}

// Cloudflare corta cualquier subida (POST) de más de ~100 MB en los planes
// Free/Pro: si la radio corre detrás del túnel, el tope de subida queda debajo.
const TOPE_SUBIDA_CLOUDFLARE = 95 * 1024 * 1024;

export function detrasDeCloudflare(): boolean {
  const proxy = process.env.TRUSTED_PROXY?.trim().toLowerCase();
  return proxy === "1" || proxy === "cloudflare";
}

export function subidaMaxBytes(): number {
  if (detrasDeCloudflare()) {
    return Math.min(respaldoMaxBytes(), TOPE_SUBIDA_CLOUDFLARE);
  }
  return respaldoMaxBytes();
}

export type InfoRespaldoCanciones = {
  canciones: number;
  tamanoBytes: number;
  partes: number;
  tamanoParteMB: number;
  subidaMaxMB: number;
  detrasDeProxy: boolean;
  detalle: { parte: number; canciones: number; tamanoBytes: number }[];
};

type Parte = { canciones: CancionBiblioteca[]; tamanoBytes: number };

function partirBiblioteca(): Parte[] {
  const enDisco = archivosAudioEnDisco();
  const ordenadas = leerBiblioteca()
    .filter((c) => enDisco.has(c.archivo))
    .sort((a, b) => a.archivo.localeCompare(b.archivo));
  const tope = parteBytes();
  const partes: Parte[] = [];
  let actual: Parte = { canciones: [], tamanoBytes: 0 };
  for (const cancion of ordenadas) {
    const peso = cancion.tamanoBytes || 0;
    if (actual.canciones.length && actual.tamanoBytes + peso > tope) {
      partes.push(actual);
      actual = { canciones: [], tamanoBytes: 0 };
    }
    actual.canciones.push(cancion);
    actual.tamanoBytes += peso;
  }
  if (actual.canciones.length) partes.push(actual);
  return partes;
}

export function infoRespaldoCanciones(): InfoRespaldoCanciones {
  const partes = partirBiblioteca();
  const tamanoBytes = partes.reduce((s, p) => s + p.tamanoBytes, 0);
  const canciones = partes.reduce((s, p) => s + p.canciones.length, 0);
  return {
    canciones,
    tamanoBytes,
    partes: Math.max(partes.length, 1),
    tamanoParteMB: Math.round(parteBytes() / (1024 * 1024)),
    subidaMaxMB: Math.round(subidaMaxBytes() / (1024 * 1024)),
    detrasDeProxy: detrasDeCloudflare(),
    detalle: partes.map((p, i) => ({
      parte: i + 1,
      canciones: p.canciones.length,
      tamanoBytes: p.tamanoBytes,
    })),
  };
}

class ColaZip {
  private items: Uint8Array[] = [];
  private total = 0;
  private productores: (() => void)[] = [];
  private consumidores: (() => void)[] = [];
  private fin = false;
  private error: unknown = null;

  push(trozo: Uint8Array): void {
    this.items.push(trozo);
    this.total += trozo.length;
    this.consumidores.shift()?.();
  }
  cerrar(): void {
    this.fin = true;
    this.consumidores.shift()?.();
  }
  fallar(error: unknown): void {
    if (this.error === null) this.error = error;
    this.fin = true;
    this.consumidores.shift()?.();
  }
  hayEspacio(): boolean {
    return this.total <= COLA_MAXIMA;
  }
  esperarEspacio(): Promise<void> {
    if (this.hayEspacio()) return Promise.resolve();
    return new Promise((resolver) => this.productores.push(resolver));
  }
  async *iterar(): AsyncGenerator<Uint8Array> {
    for (;;) {
      if (this.items.length) {
        const trozo = this.items.shift()!;
        this.total -= trozo.length;
        this.productores.shift()?.();
        yield trozo;
        continue;
      }
      if (this.error) throw this.error;
      if (this.fin) return;
      await new Promise<void>((resolver) => this.consumidores.push(resolver));
    }
  }
}

function huellaDeRuta(ruta: string): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const hash = crypto.createHash("sha256");
    const flujo = fs.createReadStream(ruta, { highWaterMark: 1024 * 1024 });
    flujo.on("data", (trozo) => hash.update(trozo));
    flujo.on("error", rechazar);
    flujo.on("end", () => resolver(hash.digest("hex")));
  });
}

async function asegurarHuellas(
  canciones: CancionBiblioteca[],
): Promise<Map<string, string>> {
  const huellas = new Map<string, string>();
  const faltantes: { archivo: string; huella: string }[] = [];
  for (const cancion of canciones) {
    if (cancion.huella) {
      huellas.set(cancion.archivo, cancion.huella);
      continue;
    }
    try {
      const huella = await huellaDeRuta(
        path.join(DIR_BIBLIOTECA, cancion.archivo),
      );
      huellas.set(cancion.archivo, huella);
      faltantes.push({ archivo: cancion.archivo, huella });
    } catch {
      /* sin archivo legible: esa canción se omite al exportar */
    }
  }
  if (faltantes.length) {
    const mapa = new Map<string, string>(
      faltantes.map((f) => [f.archivo, f.huella]),
    );
    escribirBiblioteca(
      leerBiblioteca().map((c) =>
        mapa.has(c.archivo) ? { ...c, huella: mapa.get(c.archivo)! } : c,
      ),
    );
  }
  return huellas;
}

export type CancionManifiesto = {
  archivo: string;
  titulo: string;
  artista: string;
  album?: string;
  duracionSeg: number;
  tamanoBytes: number;
  huella: string;
};

export type ManifiestoCanciones = {
  formato: number;
  creadoISO: string;
  parte: number;
  totalPartes: number;
  totalCanciones: number;
  canciones: CancionManifiesto[];
};

export type FlujoParte = {
  flujo: ReadableStream<Uint8Array>;
  parte: number;
  totalPartes: number;
  canciones: number;
  tamanoBytes: number;
};

export async function construirFlujoParte(parte: number): Promise<FlujoParte> {
  const partes = partirBiblioteca();
  if (parte < 1 || parte > Math.max(partes.length, 1)) {
    throw new Error("Esa parte no existe en la copia de canciones.");
  }
  const elegida = partes[parte - 1] ?? { canciones: [], tamanoBytes: 0 };
  const totalPartes = Math.max(partes.length, 1);
  const totalCanciones = partes.reduce((s, p) => s + p.canciones.length, 0);

  const huellas = await asegurarHuellas(elegida.canciones);
  const canciones = elegida.canciones.filter((c) => huellas.has(c.archivo));

  const cola = new ColaZip();
  let cancelado = false;

  const zip = new Zip((error, trozo, final) => {
    if (error) {
      cola.fallar(error);
      return;
    }
    if (trozo) cola.push(trozo);
    if (final) cola.cerrar();
  });

  void (async () => {
    try {
      const manifiesto: ManifiestoCanciones = {
        formato: FORMATO_CANCIONES,
        creadoISO: new Date().toISOString(),
        parte,
        totalPartes,
        totalCanciones,
        canciones: canciones.map((c) => ({
          archivo: c.archivo,
          titulo: c.titulo,
          artista: c.artista,
          ...(c.album ? { album: c.album } : {}),
          duracionSeg: c.duracionSeg,
          tamanoBytes: c.tamanoBytes,
          huella: huellas.get(c.archivo)!,
        })),
      };
      const agregarTexto = (nombre: string, texto: string) => {
        const entrada = new ZipPassThrough(nombre);
        zip.add(entrada);
        entrada.push(strToU8(texto), true);
      };
      agregarTexto("canciones.json", JSON.stringify(manifiesto, null, 2));
      agregarTexto(
        "LEEME.txt",
        [
          "COPIA DE CANCIONES — FUGATTI RADIO",
          `Parte ${parte} de ${totalPartes} · ${canciones.length} canciones · ${totalCanciones} en toda la biblioteca`,
          "",
          "Esta parte trae SOLO el audio (carpeta canciones/) y su lista",
          "(canciones.json: nombre y tamaño de cada archivo, para comprobar",
          "que nada venga dañado). Los archivos van con nombres legibles",
          "(Artista - Título); la restauración los reconoce por su lista,",
          "así que renombrarlos fuera de aquí no rompe nada.",
          "Las letras, los álbumes y las cuentas viajan en la COPIA DE DATOS",
          "(Configuración → Datos); restaura primero las canciones y después",
          "esa copia para que todo se re-empareje solo.",
          "",
          "Restaurar: panel → Configuración → Datos → «Restaurar canciones».",
          "Se puede restaurar dos veces o por partes: las repetidas se saltan.",
        ].join("\n"),
      );

      const usados = new Set<string>();
      for (const cancion of canciones) {
        if (cancelado) break;
        const ext = path.extname(cancion.archivo).toLowerCase() || ".mp3";
        const legibleBase =
          `${cancion.artista || "Sin artista"} - ${cancion.titulo || cancion.id}`
            .replace(/[\u0000-\u001f]/g, "")
            .replace(/[/\\:*?"<>|]/g, "-")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 120);
        let legible = `${legibleBase}${ext}`;
        for (let n = 2; usados.has(legible); n++) {
          legible = `${legibleBase} (${n})${ext}`;
        }
        usados.add(legible);
        const entrada = new ZipPassThrough(`canciones/${legible}`);
        zip.add(entrada);
        const ruta = path.join(DIR_BIBLIOTECA, cancion.archivo);
        const flujo = fs.createReadStream(ruta, {
          highWaterMark: TROZO_LECTURA,
        });
        await new Promise<void>((resolver, rechazar) => {
          flujo.on("error", rechazar);
          flujo.on("end", resolver);
          flujo.on("data", (trozo: Buffer) => {
            if (cancelado) {
              flujo.destroy();
              resolver();
              return;
            }

            entrada.push(
              new Uint8Array(trozo.buffer, trozo.byteOffset, trozo.byteLength),
            );
            if (!cola.hayEspacio()) {
              flujo.pause();
              void cola.esperarEspacio().then(() => flujo.resume());
            }
          });
        });
        if (cancelado) break;
        entrada.push(new Uint8Array(0), true);
      }
      zip.end();
    } catch (error) {
      cola.fallar(error);
    }
  })();

  const iterador = cola.iterar();
  const flujo = new ReadableStream<Uint8Array>({
    async pull(controlador) {
      try {
        const { value, done } = await iterador.next();
        if (done) {
          controlador.close();
          return;
        }
        controlador.enqueue(value);
      } catch (error) {
        controlador.error(error);
      }
    },
    cancel() {
      cancelado = true;
      cola.fallar(new Error("Descarga cancelada"));
      void iterador.return?.(undefined);
    },
  });

  return {
    flujo,
    parte,
    totalPartes,
    canciones: canciones.length,
    tamanoBytes: canciones.reduce((s, c) => s + c.tamanoBytes, 0),
  };
}

export type InformeImportacionCanciones = {
  importadas: number;
  yaExistentes: number;
  rechazadas: { archivo: string; motivo: string }[];
  fallidas: { archivo: string; motivo: string }[];
  ignoradas: number;
  sinManifiesto: boolean;
  letrasVinculadas: number;
  aviso: string;
};

type EntradaExtraida = {
  base: string;
  ruta: string;
  tamano: number;
  huella: string;
};

function nombreDeEntrada(nombre: string): string | null {
  for (const prefijo of ["canciones", "audio"]) {
    const base = nombrePlanoSeguro(nombre, prefijo);
    if (base && esArchivoAudio(base)) return base;
  }
  return null;
}

export async function importarRespaldoCanciones(
  rutaZip: string,
): Promise<InformeImportacionCanciones> {
  fs.mkdirSync(DIR_TMP, { recursive: true });
  const carpeta = path.join(
    DIR_TMP,
    `entrada-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
  );
  fs.mkdirSync(carpeta, { recursive: true });

  const informe: InformeImportacionCanciones = {
    importadas: 0,
    yaExistentes: 0,
    rechazadas: [],
    fallidas: [],
    ignoradas: 0,
    sinManifiesto: false,
    letrasVinculadas: 0,
    aviso: "",
  };
  const extraidas: EntradaExtraida[] = [];
  let manifiestoBytes: Uint8Array | null = null;
  let totalDescomprimido = 0;
  let entradas = 0;
  let secuencia = 0;
  const topeTotal = respaldoMaxBytes();

  try {
    await new Promise<void>((resolver, rechazar) => {
      let lector: fs.ReadStream | null = null;
      let pendientes = 0;
      let lectorTermino = false;
      let terminada = false;
      const terminar = () => {
        if (terminada) return;
        if (lectorTermino && pendientes === 0) {
          terminada = true;
          resolver();
        }
      };
      const fallar = (error: unknown) => {
        if (terminada) return;
        terminada = true;
        lector?.destroy();
        rechazar(error instanceof Error ? error : new Error(String(error)));
      };

      const unzip = new Unzip((archivo) => {
        entradas++;
        if (entradas > MAX_ENTRADAS) {
          fallar(
            new Error(
              `Ese archivo trae demasiados archivos dentro: se corta por seguridad.`,
            ),
          );
          return;
        }
        const base = nombreDeEntrada(archivo.name);
        const esManifiesto = archivo.name === "canciones.json";
        const compresionRara =
          archivo.compression !== 0 && archivo.compression !== 8;
        if ((!base && !esManifiesto) || compresionRara) {
          informe.ignoradas++;
          archivo.ondata = () => undefined;
          archivo.terminate?.();
          return;
        }

        if (esManifiesto) {
          const trozos: Uint8Array[] = [];
          archivo.ondata = (error, trozo, final) => {
            if (error) {
              fallar(error);
              return;
            }
            trozos.push(trozo);
            if (final) {
              const juntos = new Uint8Array(
                trozos.reduce((s, t) => s + t.length, 0),
              );
              let offset = 0;
              for (const t of trozos) {
                juntos.set(t, offset);
                offset += t.length;
              }
              manifiestoBytes = juntos;
            }
          };
          archivo.start();
          return;
        }

        const ruta = path.join(carpeta, `${secuencia++}-${base}`);
        const escritor = fs.createWriteStream(ruta);
        // Sin esto, un disco lleno durante el desempaquetado tumba el proceso.
        escritor.on("error", (errorEscritura: Error) =>
          fallar(
            new Error(
              `el disco no pudo guardar la canción: ${errorEscritura.message}`,
            ),
          ),
        );
        const hash = crypto.createHash("sha256");
        let escritos = 0;
        let rechazada: string | null = null;
        let cerrado = false;
        pendientes++;

        const cola: Buffer[] = [];
        let terminadaEntrada = false;
        const cerrarEntrada = () => {
          if (terminadaEntrada) return;
          terminadaEntrada = true;
          escritor.end(() => {
            pendientes--;
            try {
              if (rechazada === null && escritos === 0) {
                rechazada = "llegó vacía";
              }
              if (rechazada !== null) {
                fs.rmSync(ruta, { force: true });
                informe.rechazadas.push({ archivo: base!, motivo: rechazada });
              } else {
                extraidas.push({
                  base: base!,
                  ruta,
                  tamano: escritos,
                  huella: hash.digest("hex"),
                });
              }
            } catch (error) {
              fallar(error);
              return;
            }
            terminar();
          });
        };
        const drenar = () => {
          while (cola.length && !escritor.writableNeedDrain) {
            const trozo = cola.shift()!;
            if (rechazada !== null) continue;
            escritos += trozo.length;
            totalDescomprimido += trozo.length;
            if (totalDescomprimido > topeTotal) {
              fallar(
                new Error(
                  `El archivo, al descomprimirse, pasa de ${Math.round(topeTotal / 1024 / 1024)} MB: se corta por seguridad.`,
                ),
              );
              return;
            }
            hash.update(trozo);
            escritor.write(trozo);
          }
          if (!cola.length && cerrado) cerrarEntrada();
          else if (cola.length) escritor.once("drain", drenar);
        };
        archivo.ondata = (error, trozo, final) => {
          try {
            if (error) {
              escritor.destroy();
              fallar(error);
              return;
            }
            if (rechazada === null && trozo.length) {
              if (
                escritos +
                  cola.reduce((s, t) => s + t.length, 0) +
                  trozo.length >
                TAMANO_MAXIMO
              ) {
                rechazada = "pasa de 60 MB (el tope por canción)";
              } else {
                cola.push(Buffer.from(trozo));
              }
            }
            if (final) {
              cerrado = true;
            }
            drenar();
          } catch (error) {
            escritor.destroy();
            fallar(error);
          }
        };
        archivo.start();
      });
      unzip.register(UnzipPassThrough);
      unzip.register(UnzipInflate);

      lector = fs.createReadStream(rutaZip, { highWaterMark: TROZO_LECTURA });
      lector.on("error", fallar);
      lector.on("end", () => {
        lectorTermino = true;
        terminar();
      });
      lector.on("data", (trozo: Buffer) => {
        unzip.push(
          new Uint8Array(trozo.buffer, trozo.byteOffset, trozo.byteLength),
        );
      });
    });

    let manifiesto: ManifiestoCanciones | null = null;
    if (manifiestoBytes) {
      try {
        const parseado = JSON.parse(
          new TextDecoder().decode(manifiestoBytes),
        ) as ManifiestoCanciones;
        if (parseado && Array.isArray(parseado.canciones)) {
          manifiesto = parseado;
        }
      } catch {
        manifiesto = null;
      }
    }
    if (!manifiesto) informe.sinManifiesto = true;
    const porArchivo = new Map(
      (manifiesto?.canciones ?? []).map((c) => [c.archivo, c]),
    );

    const porHuella = new Map(
      (manifiesto?.canciones ?? [])
        .filter((c) => c.huella)
        .map((c) => [c.huella, c]),
    );

    const verificadas: EntradaExtraida[] = [];
    for (const entrada of extraidas) {
      const esperada =
        porHuella.get(entrada.huella) ?? porArchivo.get(entrada.base);
      if (!esperada) {
        verificadas.push(entrada);
        continue;
      }
      if (esperada.huella && esperada.huella !== entrada.huella) {
        informe.rechazadas.push({
          archivo: entrada.base,
          motivo:
            "el archivo viene dañado o alterado (no coincide con la lista de la copia)",
        });
        continue;
      }
      if (esperada.tamanoBytes && esperada.tamanoBytes !== entrada.tamano) {
        informe.rechazadas.push({
          archivo: entrada.base,
          motivo: `el tamaño no cuadra con la lista de la copia (${entrada.tamano} contra ${esperada.tamanoBytes} bytes)`,
        });
        continue;
      }
      verificadas.push(entrada);
    }

    const existentes = new Set<string>();
    for (const cancion of leerBiblioteca()) {
      const huella = huellaDeCancion(cancion);
      if (huella) existentes.add(huella);
    }
    const nuevas: EntradaExtraida[] = [];
    for (const entrada of verificadas) {
      if (existentes.has(entrada.huella)) {
        informe.yaExistentes++;
        continue;
      }
      nuevas.push(entrada);
    }

    for (const entrada of nuevas) {
      const datos =
        porHuella.get(entrada.huella) ?? porArchivo.get(entrada.base);
      try {
        await adoptarArchivoDeRespaldo(entrada.ruta, {
          huella: entrada.huella,
          tamanoBytes: entrada.tamano,
          ...(datos?.titulo ? { titulo: datos.titulo } : {}),
          ...(datos?.artista ? { artista: datos.artista } : {}),
          ...(datos?.album ? { album: datos.album } : {}),
          ...(datos?.duracionSeg ? { duracionSeg: datos.duracionSeg } : {}),
        });
        informe.importadas++;
      } catch (error) {
        const motivo =
          error instanceof Error ? error.message : "no se pudo registrar";
        if (motivo.includes("ya está en la biblioteca")) {
          informe.yaExistentes++;
        } else {
          informe.fallidas.push({ archivo: entrada.base, motivo });
        }
      }
    }

    if (informe.importadas) {
      const reclamadas = reclamarLetrasPendientes(leerBiblioteca());
      if (reclamadas) informe.letrasVinculadas = reclamadas;
    }

    const partes: string[] = [];
    partes.push(`${informe.importadas} canciones restauradas`);
    if (informe.letrasVinculadas)
      partes.push(`${informe.letrasVinculadas} letras vinculadas`);
    if (informe.yaExistentes)
      partes.push(`${informe.yaExistentes} ya estaban (se saltaron)`);
    if (informe.rechazadas.length)
      partes.push(`${informe.rechazadas.length} rechazadas`);
    if (informe.fallidas.length)
      partes.push(`${informe.fallidas.length} fallidas`);
    if (informe.ignoradas)
      partes.push(
        `${informe.ignoradas} archivos ignorados (no eran canciones)`,
      );
    if (informe.sinManifiesto) {
      partes.push(
        "sin lista de la copia: no se pudo comprobar que los archivos estén completos",
      );
    }
    informe.aviso = `Restauración de canciones terminada: ${partes.join(", ")}.`;
    return informe;
  } finally {
    try {
      fs.rmSync(carpeta, { recursive: true, force: true });
    } catch {
      /* nada */
    }
  }
}

export function espacioLibreBytes(): number {
  try {
    fs.mkdirSync(DIR_TMP, { recursive: true });
    const stats = fs.statfsSync(DIR_TMP);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return 0;
  }
}

export function faltaEspacio(bytesEntrada: number): number {
  const libre = espacioLibreBytes();
  if (!libre) return 0;
  const necesario = bytesEntrada * 2 + 64 * 1024 * 1024;
  return Math.max(0, necesario - libre);
}
