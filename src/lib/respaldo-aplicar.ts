import fs from "node:fs";
import path from "node:path";
import {
  archivosAudioEnDisco,
  escribirBiblioteca,
  huellaDeCancion,
  leerBiblioteca,
  llaveDuplicado,
  type CancionBiblioteca,
} from "./biblioteca";
import { nombrePlanoSeguro } from "./subidas";
import { leerIndiceLetras, restaurarLetras, type EntradaLetra, type IndiceLetras } from "./letras";
import { guardarLetrasPendientes } from "./letras-pendientes";
import { fusionarAlbumes } from "./albumes";
import { DIR_FOTOS_CUENTAS, recuperarCuentas } from "./cuentas";
import {
  escribirEstadoRadio,
  horaValida,
  leerEstadoRadio,
} from "./estado-radio";
import { fusionarHistorial } from "./oyentes";
import { escribirRedes } from "./redes";
import { invalidarSenalMemo } from "./senal-extendida";
import { DIR_SITIO_IMAGENES, guardarFestival } from "./festival-datos";
import { conCandadoPesado, tocarCentinela } from "./db";
import { murallaRestauracion } from "./muralla";
import { importarEventos } from "./auditoria";
import {
  type EntradasRespaldo,
  type InformeRespaldo,
  TAMANO_IMAGEN_MAX,
  DIR_PORTADAS,
  DIR_CARATULAS,
} from "./respaldo-tipos";
import { apartarInstantanea } from "./respaldo-instantanea";

function extraerImagenes(
  archivos: Map<string, Buffer>,
  prefijo: string,
  carpeta: string,
): number {
  let escritas = 0;
  for (const [ruta, contenido] of archivos) {
    if (!ruta.startsWith(`${prefijo}/`)) continue;
    const base = nombrePlanoSeguro(ruta, prefijo);
    if (!base || !contenido.length || contenido.length > TAMANO_IMAGEN_MAX)
      continue;
    fs.mkdirSync(carpeta, { recursive: true });
    fs.writeFileSync(path.join(carpeta, base), contenido);
    escritas++;
  }
  return escritas;
}

export function aplicarRespaldo(r: EntradasRespaldo): Promise<InformeRespaldo> {
  return conCandadoPesado(() =>
    murallaRestauracion(() => aplicarRespaldoCuerpo(r)),
  );
}

async function aplicarRespaldoCuerpo(
  r: EntradasRespaldo,
): Promise<InformeRespaldo> {
  for (const clave of [
    "senal",
    "silencio",
    "biblioteca",
    "letras",
    "albumes",
    "redes",
  ]) {
    tocarCentinela(clave);
  }
  if (!r.biblio.length && !r.letras && !r.baseRadio) {
    throw new Error("La copia no trae los datos de la biblioteca.");
  }

  if (r.baseRadio) {
    apartarInstantanea(r.baseRadio);
  }

  const informe: InformeRespaldo = {
    cancionesRestauradas: 0,
    cancionesSinAudio: 0,
    metadatosAplicados: 0,
    letrasVinculadas: 0,
    letrasYaEstaban: 0,
    letrasPendientes: 0,
    albumesRestaurados: 0,
    cuentasRecuperadas: 0,
    silencioNocturnoRestaurado: false,
    historialFusionado: false,
    festivalRestaurado: false,
    imagenesEscritas: 0,
    audioIgnorado: r.audioIgnorado,
    aviso: "",
  };

  informe.imagenesEscritas =
    extraerImagenes(r.archivos, "portadas", DIR_PORTADAS) +
    extraerImagenes(r.archivos, "caratulas-albumes", DIR_CARATULAS) +
    extraerImagenes(r.archivos, "fotos-cuentas", DIR_FOTOS_CUENTAS) +
    extraerImagenes(r.archivos, "imagenes-sitio", DIR_SITIO_IMAGENES);

  if (r.albumes) informe.albumesRestaurados = fusionarAlbumes(r.albumes);

  const actuales = leerBiblioteca();
  const enDisco = archivosAudioEnDisco();

  const idsActuales = new Set(actuales.map((c) => c.id));
  const restauradas: CancionBiblioteca[] = [];
  for (const b of r.biblio) {
    if (idsActuales.has(b.id)) continue;
    if (!enDisco.has(b.archivo)) {
      informe.cancionesSinAudio++;
      continue;
    }
    const copia = { ...b };
    if (copia.portada?.startsWith("/api/")) {
      const base = path.basename(copia.portada);
      if (!fs.existsSync(path.join(DIR_PORTADAS, base))) delete copia.portada;
    }
    restauradas.push(copia);
    idsActuales.add(copia.id);
  }
  informe.cancionesRestauradas = restauradas.length;

  const lista = [...actuales, ...restauradas];

  const porHuella = new Map<string, CancionBiblioteca>();
  const porNombre = new Map<string, CancionBiblioteca>();
  for (const b of r.biblio) {
    if (b.huella) porHuella.set(b.huella, b);
    porNombre.set(
      `${llaveDuplicado(b.titulo)}|${llaveDuplicado(b.artista)}|${b.duracionSeg}`,
      b,
    );
  }
  const idsAlbumes = new Set((r.albumes ?? []).map((a) => a.id));

  for (const cancion of lista) {
    const nombre = `${llaveDuplicado(cancion.titulo)}|${llaveDuplicado(cancion.artista)}|${cancion.duracionSeg}`;
    const huella = cancion.huella ?? huellaDeCancion(cancion);
    const b = (huella && porHuella.get(huella)) || porNombre.get(nombre);
    if (!b || b.id === cancion.id) continue;

    let cambio = false;
    if (b.titulo && b.titulo !== cancion.titulo) {
      cancion.titulo = b.titulo;
      cambio = true;
    }
    if (b.artista && b.artista !== cancion.artista) {
      cancion.artista = b.artista;
      cambio = true;
    }
    if (b.album && b.album !== cancion.album) {
      cancion.album = b.album;
      cambio = true;
    }
    if (
      b.albumId &&
      idsAlbumes.has(b.albumId) &&
      cancion.albumId !== b.albumId
    ) {
      cancion.albumId = b.albumId;
      cambio = true;
    }
    if (typeof b.activa === "boolean" && b.activa !== cancion.activa) {
      cancion.activa = b.activa;
      cambio = true;
    }
    if (b.portada && b.portada !== cancion.portada) {
      const local = path.basename(b.portada);
      if (
        b.portada.startsWith("http") ||
        fs.existsSync(path.join(DIR_PORTADAS, local))
      ) {
        cancion.portada = b.portada;
        cambio = true;
      }
    }
    if (cambio) informe.metadatosAplicados++;
  }

  if (r.letras) {
    const porIdRespaldo = new Map(r.biblio.map((b) => [b.id, b]));
    const final: IndiceLetras = { ...leerIndiceLetras() };
    const huerfanas: Record<string, EntradaLetra> = {};

    for (const [idViejo, entrada] of Object.entries(r.letras)) {
      const tieneLetra = !!entrada.letra?.trim();
      const instrumental = entrada.instrumental === true;
      if (!tieneLetra && !instrumental) continue;

      const b = porIdRespaldo.get(idViejo);
      const destino =
        lista.find((c) => c.id === idViejo) ??
        (b?.huella
          ? lista.find((c) => (c.huella ?? huellaDeCancion(c)) === b.huella)
          : undefined) ??
        (b
          ? lista.find(
              (c) =>
                llaveDuplicado(c.titulo) === llaveDuplicado(b.titulo) &&
                llaveDuplicado(c.artista) === llaveDuplicado(b.artista) &&
                c.duracionSeg > 0 &&
                b.duracionSeg > 0 &&
                Math.abs(c.duracionSeg - b.duracionSeg) <= 3,
            )
          : undefined);
      if (!destino) {
        if (b) huerfanas[idViejo] = entrada;
        continue;
      }

      const previa = final[destino.id];
      if (
        previa?.letra === entrada.letra &&
        !!previa?.instrumental === instrumental
      ) {
        informe.letrasYaEstaban++;
        continue;
      }
      final[destino.id] = {
        titulo: destino.titulo,
        artista: destino.artista,
        ...(tieneLetra ? { letra: entrada.letra } : {}),
        actualizadoISO: entrada.actualizadoISO ?? new Date().toISOString(),
        ...(instrumental ? { instrumental: true } : {}),
      };
      informe.letrasVinculadas++;
    }
    await restaurarLetras(final);
    if (Object.keys(huerfanas).length) {
      informe.letrasPendientes = guardarLetrasPendientes(r.biblio, huerfanas, lista);
    }
  }

  if (r.cuentas) informe.cuentasRecuperadas = recuperarCuentas(r.cuentas);

  if (r.estado?.nocturno) {
    const actual = leerEstadoRadio();
    escribirEstadoRadio({
      emergencia: actual.emergencia,
      nocturno: {
        activo: r.estado.nocturno.activo === true,
        desde: horaValida(r.estado.nocturno.desde)
          ? r.estado.nocturno.desde
          : actual.nocturno.desde,
        hasta: horaValida(r.estado.nocturno.hasta)
          ? r.estado.nocturno.hasta
          : actual.nocturno.hasta,
      },
    });
    informe.silencioNocturnoRestaurado = true;
  }

  if (r.oyentes) informe.historialFusionado = fusionarHistorial(r.oyentes);

  if (r.redes) escribirRedes(r.redes);

  if (r.festival) {
    const cambios = { ...r.festival };
    for (const campo of ["logoUrl", "cartelUrl"] as const) {
      const urlCampo = cambios[campo];
      if (
        typeof urlCampo === "string" &&
        urlCampo.startsWith("/api/radio/imagen/")
      ) {
        const archivo = path.basename(urlCampo);
        if (!fs.existsSync(path.join(DIR_SITIO_IMAGENES, archivo)))
          delete cambios[campo];
      }
    }
    guardarFestival(cambios);
    informe.festivalRestaurado = true;
  }

  escribirBiblioteca(lista);
  invalidarSenalMemo();

  if (r.bitacora) importarEventos(r.bitacora);

  const partes: string[] = [];
  if (informe.cancionesRestauradas)
    partes.push(
      `${informe.cancionesRestauradas} canciones de vuelta a la biblioteca`,
    );
  if (informe.metadatosAplicados)
    partes.push(
      `${informe.metadatosAplicados} canciones con datos recuperados`,
    );
  if (informe.letrasVinculadas)
    partes.push(`${informe.letrasVinculadas} letras vinculadas`);
  if (informe.letrasYaEstaban)
    partes.push(`${informe.letrasYaEstaban} letras que ya estaban al día`);
  if (informe.letrasPendientes)
    partes.push(
      `${informe.letrasPendientes} letras a la espera de su canción (se vinculan solas al restaurar las canciones)`,
    );
  if (informe.albumesRestaurados)
    partes.push(`${informe.albumesRestaurados} álbumes`);
  if (informe.cuentasRecuperadas)
    partes.push(`${informe.cuentasRecuperadas} cuentas`);
  if (informe.festivalRestaurado) partes.push("datos del festival");
  if (informe.imagenesEscritas)
    partes.push(`${informe.imagenesEscritas} imágenes`);
  if (informe.silencioNocturnoRestaurado)
    partes.push("silencio nocturno restaurado");
  if (informe.historialFusionado) partes.push("historial de oyentes fusionado");
  if (informe.cancionesSinAudio)
    partes.push(
      `${informe.cancionesSinAudio} canciones de la copia sin audio en disco (se omitieron)`,
    );
  if (informe.audioIgnorado)
    partes.push(
      `${informe.audioIgnorado} canciones ignoradas: el audio se restaura aparte, con «Restaurar canciones»`,
    );
  informe.aviso = partes.length
    ? `Copia restaurada: ${partes.join(", ")}.`
    : "Copia revisada: todo ya estaba en su lugar.";
  return informe;
}


