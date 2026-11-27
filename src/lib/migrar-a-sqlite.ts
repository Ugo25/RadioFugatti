import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MIGRACIONES, tocarCentinela } from "./db";

const MEDIA = path.join(process.cwd(), "media");
const DB = path.join(MEDIA, "radio.db");
const RESPALDO_JSON = path.join(MEDIA, "_antes-de-sqlite");

const ARCHIVOS = [
  "biblioteca.json",
  "letras.json",
  "albumes.json",
  "cuentas.json",
  "config.json",
  "redes.json",
  "aire.json",
  "oyentes.json",
  "estado-radio.json",
  "auditoria.jsonl",
] as const;

function leerJson(nombre: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path.join(MEDIA, nombre), "utf8"));
  } catch {
    return null;
  }
}

export type InformeMigracion = {
  migro: boolean;
  motivo: string;
  canciones: number;
  letras: number;
  albumes: number;
  cuentas: number;
  eventos: number;
  ajustes: string[];
};

export function haceFaltaMigrar(): boolean {
  if (fs.existsSync(DB)) {
    try {
      const db = new DatabaseSync(DB, { readOnly: true });
      const v = (
        db.prepare("PRAGMA user_version").get() as { user_version: number }
      ).user_version;
      db.close();
      if (v > 0) return false;
    } catch {}
  }
  return ARCHIVOS.some((n) => fs.existsSync(path.join(MEDIA, n)));
}

export function migrar(conexionApp: () => unknown): InformeMigracion {
  const vacio: InformeMigracion = {
    migro: false,
    motivo: "",
    canciones: 0,
    letras: 0,
    albumes: 0,
    cuentas: 0,
    eventos: 0,
    ajustes: [],
  };
  if (!haceFaltaMigrar()) {
    return {
      ...vacio,
      motivo: "ya hay base de datos (o no hay JSON que migrar)",
    };
  }

  fs.mkdirSync(RESPALDO_JSON, { recursive: true });
  for (const nombre of ARCHIVOS) {
    const origen = path.join(MEDIA, nombre);
    if (fs.existsSync(origen)) {
      fs.copyFileSync(origen, path.join(RESPALDO_JSON, nombre));
    }
  }

  const db = new DatabaseSync(DB);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  for (const paso of MIGRACIONES) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(paso.sql);
      db.exec(`PRAGMA user_version = ${paso.version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();

      try {
        fs.rmSync(DB, { force: true });
        fs.rmSync(`${DB}-wal`, { force: true });
        fs.rmSync(`${DB}-shm`, { force: true });
      } catch {}
      throw new Error(
        `La migración a la base de datos falló al crear el esquema: ` +
          `${error instanceof Error ? error.message : String(error)}. ` +
          "No se cambió nada: los datos de siempre siguen donde estaban " +
          "y la copia de seguridad quedó junto a ellos " +
          "(ver INSTALACION.md, sección «Actualizar a la versión con base de datos»).",
      );
    }
  }

  const informe: InformeMigracion = {
    ...vacio,
    migro: true,
    motivo: "migrados los JSON de siempre",
  };

  try {
    db.exec("BEGIN IMMEDIATE");
    const stmt = (sql: string) => db.prepare(sql);

    const biblio = leerJson("biblioteca.json") as
      | { id?: string; archivo?: string }[]
      | null;
    if (Array.isArray(biblio)) {
      const s = stmt(
        "INSERT OR REPLACE INTO canciones (id, archivo, titulo, artista, album, albumId, portada, duracionSeg, tamanoBytes, subidoISO, activa, huella) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      );
      for (const c of biblio) {
        if (!c?.id || !c?.archivo) continue;
        s.run(
          c.id,
          c.archivo,
          String((c as { titulo?: string }).titulo ?? "Sin título"),
          String((c as { artista?: string }).artista ?? ""),
          (c as { album?: string }).album ?? "",
          (c as { albumId?: string }).albumId ?? null,
          (c as { portada?: string }).portada ?? null,
          Number((c as { duracionSeg?: number }).duracionSeg) || 0,
          Number((c as { tamanoBytes?: number }).tamanoBytes) || 0,
          String(
            (c as { subidoISO?: string }).subidoISO ?? new Date().toISOString(),
          ),
          (c as { activa?: boolean }).activa === false ? 0 : 1,
          (c as { huella?: string }).huella ?? null,
        );
        informe.canciones++;
      }
    }

    const letras = leerJson("letras.json") as Record<string, unknown> | null;
    if (letras && typeof letras === "object" && !Array.isArray(letras)) {
      const s = stmt("INSERT OR REPLACE INTO letras (id, texto) VALUES (?, ?)");
      for (const [id, entrada] of Object.entries(letras)) {
        s.run(id, JSON.stringify(entrada));
        informe.letras++;
      }
    }

    const albumes = leerJson("albumes.json") as unknown[] | null;
    if (Array.isArray(albumes)) {
      const s = stmt(
        "INSERT OR REPLACE INTO albumes (id, datos, orden) VALUES (?, ?, ?)",
      );
      albumes.forEach((a, i) => {
        const album = a as { id?: string };
        if (!album?.id) return;
        s.run(album.id, JSON.stringify(a), i);
        informe.albumes++;
      });
    }

    const cuentas = leerJson("cuentas.json") as unknown[] | null;
    if (Array.isArray(cuentas)) {
      const s = stmt(
        "INSERT OR REPLACE INTO cuentas (id, datos) VALUES (?, ?)",
      );
      for (const c of cuentas) {
        const cuenta = c as { id?: string };
        if (!cuenta?.id) continue;
        s.run(cuenta.id, JSON.stringify(c));
        informe.cuentas++;
      }
    }

    const config = leerJson("config.json") as Record<string, unknown> | null;
    if (config && typeof config === "object") {
      const sanitizado = { ...config };
      delete sanitizado.spotify;
      stmt(
        "INSERT OR REPLACE INTO ajustes (clave, valor) VALUES ('config', ?)",
      ).run(JSON.stringify(sanitizado));
      informe.ajustes.push("config");
    }
    const redes = leerJson("redes.json");
    if (redes) {
      stmt(
        "INSERT OR REPLACE INTO ajustes (clave, valor) VALUES ('redes', ?)",
      ).run(JSON.stringify(redes));
      informe.ajustes.push("redes");
    }
    const aire = leerJson("aire.json");
    if (aire && typeof aire === "object") {
      const a = aire as { origen?: number; sello?: number; pistas?: unknown[] };
      stmt(
        "INSERT OR REPLACE INTO aire (id, origen, sello, pistas) VALUES (1, ?, ?, ?)",
      ).run(
        Number(a.origen) || 0,
        Number(a.sello) || 0,
        JSON.stringify(a.pistas ?? []),
      );
      informe.ajustes.push("aire");
    }
    const oyentes = leerJson("oyentes.json") as {
      puntos?: { t: number; n: number }[];
    } | null;
    if (oyentes?.puntos) {
      const s = stmt("INSERT OR REPLACE INTO oyentes (t, n) VALUES (?, ?)");
      for (const p of oyentes.puntos) s.run(Number(p.t) || 0, Number(p.n) || 0);
      informe.ajustes.push("oyentes");
    }
    const estado = leerJson("estado-radio.json");
    if (estado && typeof estado === "object") {
      stmt(
        "INSERT OR REPLACE INTO ajustes (clave, valor) VALUES ('estadoRadio', ?)",
      ).run(JSON.stringify(estado));
      informe.ajustes.push("estadoRadio");
    }

    try {
      const jsonl = fs.readFileSync(
        path.join(MEDIA, "auditoria.jsonl"),
        "utf8",
      );
      const s = stmt(
        "INSERT INTO auditoria (fechaISO, actor, accion, detalle) VALUES (?, ?, ?, ?)",
      );
      for (const linea of jsonl.split("\n")) {
        const limpio = linea.trim();
        if (!limpio) continue;
        try {
          const e = JSON.parse(limpio) as {
            fechaISO?: string;
            actor?: string;
            accion?: string;
            detalle?: string;
          };
          if (
            typeof e.fechaISO === "string" &&
            typeof e.actor === "string" &&
            typeof e.accion === "string"
          ) {
            s.run(
              e.fechaISO,
              e.actor.slice(0, 120),
              e.accion.slice(0, 120),
              e.detalle?.slice(0, 300) ?? null,
            );
            informe.eventos++;
          }
        } catch {}
      }
    } catch {}

    stmt(
      "INSERT OR REPLACE INTO sello_biblioteca (id, sello) VALUES (1, 1)",
    ).run();

    const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    const esperadoCanciones = Array.isArray(biblio)
      ? biblio.filter((c) => c?.id && c?.archivo).length
      : 0;
    const realCanciones = n("SELECT COUNT(*) n FROM canciones");
    if (realCanciones !== esperadoCanciones) {
      throw new Error(
        `conteo de canciones: JSON ${esperadoCanciones} ≠ base ${realCanciones}`,
      );
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    db.close();
    try {
      fs.rmSync(DB, { force: true });
      fs.rmSync(`${DB}-wal`, { force: true });
      fs.rmSync(`${DB}-shm`, { force: true });
    } catch {}
    throw new Error(
      `La migración a la base de datos falló: ` +
        `${error instanceof Error ? error.message : String(error)}. ` +
        "No se cambió nada: los datos de siempre siguen donde estaban " +
        "y la copia de seguridad quedó junto a ellos " +
        "(ver INSTALACION.md, sección «Actualizar a la versión con base de datos»).",
    );
  }

  db.close();

  void conexionApp;
  for (const clave of [
    "senal",
    "silencio",
    "biblioteca",
    "letras",
    "albumes",
    "redes",
  ]) {
    try {
      tocarCentinela(clave);
    } catch {}
  }
  return informe;
}
