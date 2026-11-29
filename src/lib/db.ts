import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const ARCHIVO_DB = path.join(process.cwd(), "media", "radio.db");
const CARPETA = path.dirname(ARCHIVO_DB);

let db: DatabaseSync | null = null;
let problemaArranque: string | null = null;

export function conexion(): DatabaseSync {
  if (db) return db;

  fs.mkdirSync(CARPETA, { recursive: true });
  try {
    db = new DatabaseSync(ARCHIVO_DB);
  } catch (error) {
    problemaArranque = `La base de datos no se pudo abrir: ${
      error instanceof Error ? error.message : String(error)
    }.`;
    console.error(
      "⚠ " +
        problemaArranque +
        " Restaura la copia de datos del panel " +
        "(ver INSTALACION.md §'Actualizar a la versión con base de datos').",
    );
    throw error;
  }

  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");

  const chequeo = consultaUnica<{ quick_check: string }>("PRAGMA quick_check");
  if (chequeo && chequeo.quick_check !== "ok") {
    problemaArranque = `La base de datos de la radio está dañada (${chequeo.quick_check}).`;
    console.error(
      "⚠ " +
        problemaArranque +
        " Restaura la copia de datos del panel (ver INSTALACION.md §'Actualizar a la versión con base de datos').",
    );
  }

  aplicarMigraciones();
  return db;
}

export function estadoBase(): boolean {
  try {
    conexion();
  } catch {
    return false;
  }
  return problemaArranque === null;
}

export function baseSana(): boolean {
  return problemaArranque === null;
}

export function problemaBase(): string | null {
  return problemaArranque;
}

type ParamSQL = string | number | bigint | null | Uint8Array;

export function consultaUnica<T>(
  sql: string,
  params: ParamSQL[] = [],
): T | undefined {
  return conexion()
    .prepare(sql)
    .get(...params) as T | undefined;
}

export function consultaTodas<T>(sql: string, params: ParamSQL[] = []): T[] {
  return conexion()
    .prepare(sql)
    .all(...params) as T[];
}

export function ejecutar(sql: string, params: ParamSQL[] = []): number {
  const info = conexion()
    .prepare(sql)
    .run(...params);
  return Number(info.changes);
}

export function sentencia(sql: string) {
  return conexion().prepare(sql);
}

export function transaccion<T>(fn: () => T, inmediata = false): T {
  conexion().exec(inmediata ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const resultado = fn();
    conexion().exec("COMMIT");
    return resultado;
  } catch (error) {
    try {
      conexion().exec("ROLLBACK");
    } catch {}
    throw error;
  }
}

type PasoMigracion = {
  version: number;
  descripcion: string;
  sql: string;
};

export const MIGRACIONES: PasoMigracion[] = [
  {
    version: 1,
    descripcion: "esquema inicial de la radio",
    sql: `
      CREATE TABLE IF NOT EXISTS ajustes (
        clave TEXT PRIMARY KEY,
        valor TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS canciones (
        id TEXT PRIMARY KEY,
        archivo TEXT NOT NULL UNIQUE,
        titulo TEXT NOT NULL,
        artista TEXT NOT NULL DEFAULT '',
        album TEXT NOT NULL DEFAULT '',
        albumId TEXT,
        portada TEXT,
        duracionSeg INTEGER NOT NULL,
        tamanoBytes INTEGER NOT NULL,
        subidoISO TEXT NOT NULL,
        activa INTEGER NOT NULL DEFAULT 1,
        huella TEXT UNIQUE
      ) STRICT;

      CREATE TABLE IF NOT EXISTS letras (
        id TEXT PRIMARY KEY,
        texto TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS albumes (
        id TEXT PRIMARY KEY,
        datos TEXT NOT NULL,
        orden INTEGER NOT NULL DEFAULT 0
      ) STRICT;

      CREATE TABLE IF NOT EXISTS cuentas (
        id TEXT PRIMARY KEY,
        datos TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS auditoria (
        fila INTEGER PRIMARY KEY AUTOINCREMENT,
        fechaISO TEXT NOT NULL,
        actor TEXT NOT NULL,
        accion TEXT NOT NULL,
        detalle TEXT
      ) STRICT;
      CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON auditoria (fechaISO DESC);
      CREATE INDEX IF NOT EXISTS idx_auditoria_actor ON auditoria (actor);

      CREATE TABLE IF NOT EXISTS oyentes (
        t INTEGER PRIMARY KEY,
        n INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS aire (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        origen INTEGER NOT NULL,
        sello INTEGER NOT NULL,
        pistas TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sello_biblioteca (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        sello INTEGER NOT NULL DEFAULT 0
      ) STRICT;
    `,
  },
  {
    version: 2,
    descripcion: "centinela de cambios por versiones en la base",
    sql: `
      CREATE TABLE IF NOT EXISTS centinela_versiones (
        clave TEXT PRIMARY KEY,
        version INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      INSERT OR IGNORE INTO centinela_versiones (clave, version) VALUES
        ('senal', 0), ('silencio', 0), ('biblioteca', 0), ('letras', 0),
        ('albumes', 0), ('redes', 0);

      -- Triggers: TODA escritura de las tablas vigiladas sube su versión,
      -- dentro de la MISMA transacción (cubre panel, importación,
      -- restauración y migración; la bitácora y las copias no cuentan:
      -- sus tablas no tienen trigger). PRAGMA data_version no sirve
      -- para la propia conexión: este contador sí.
      CREATE TRIGGER IF NOT EXISTS trg_canciones_ins AFTER INSERT ON canciones
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'biblioteca'; END;
      CREATE TRIGGER IF NOT EXISTS trg_canciones_upd AFTER UPDATE ON canciones
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'biblioteca'; END;
      CREATE TRIGGER IF NOT EXISTS trg_canciones_del AFTER DELETE ON canciones
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'biblioteca'; END;

      CREATE TRIGGER IF NOT EXISTS trg_letras_ins AFTER INSERT ON letras
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'letras'; END;
      CREATE TRIGGER IF NOT EXISTS trg_letras_upd AFTER UPDATE ON letras
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'letras'; END;
      CREATE TRIGGER IF NOT EXISTS trg_letras_del AFTER DELETE ON letras
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'letras'; END;

      CREATE TRIGGER IF NOT EXISTS trg_albumes_ins AFTER INSERT ON albumes
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'albumes'; END;
      CREATE TRIGGER IF NOT EXISTS trg_albumes_upd AFTER UPDATE ON albumes
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'albumes'; END;
      CREATE TRIGGER IF NOT EXISTS trg_albumes_del AFTER DELETE ON albumes
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'albumes'; END;

      CREATE TRIGGER IF NOT EXISTS trg_aire_upt AFTER UPDATE ON aire
        BEGIN UPDATE centinela_versiones SET version = version + 1 WHERE clave = 'senal'; END;
    `,
  },
  {
    version: 3,
    descripcion: "duración precisa de las canciones para la señal",
    sql: `
      ALTER TABLE canciones ADD COLUMN duracionMs INTEGER NOT NULL DEFAULT 0;
      INSERT OR IGNORE INTO sello_biblioteca (id, sello) VALUES (1, 0);
    `,
  },
];

function aplicarMigraciones(): void {
  if (!db) return;
  const version = (
    db.prepare("PRAGMA user_version").get() as { user_version: number }
  ).user_version;

  for (const paso of MIGRACIONES) {
    if (paso.version <= version) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(paso.sql);
      db.exec(`PRAGMA user_version = ${paso.version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");

      throw new Error(
        `La migración de la base de datos (${paso.descripcion}) falló: ` +
          `${error instanceof Error ? error.message : String(error)}. ` +
          "La radio no arranca con una base a medias: revisa el disco y la copia de datos.",
      );
    }
  }
}

export function versionBase(): number {
  const fila = consultaUnica<{ user_version: number }>("PRAGMA user_version");
  return fila ? fila.user_version : 0;
}

export function leerAjuste<T>(clave: string): T | null {
  const fila = consultaUnica<{ valor: string }>(
    "SELECT valor FROM ajustes WHERE clave = ?",
    [clave],
  );
  if (!fila) return null;
  try {
    return JSON.parse(fila.valor) as T;
  } catch {
    return null;
  }
}

export function escribirAjuste(clave: string, valor: unknown): void {
  conexion()
    .prepare(
      "INSERT INTO ajustes (clave, valor) VALUES (?, ?) " +
        "ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor",
    )
    .run(clave, JSON.stringify(valor));
}

export function tocarCentinela(clave: string): void {
  try {
    conexion()
      .prepare(
        "UPDATE centinela_versiones SET version = version + 1 WHERE clave = ?",
      )
      .run(clave);
  } catch {}
}

let instantaneaEnCurso = false;

export function instantanea(destino: string): void {
  let espera = 0;
  while (instantaneaEnCurso && espera < 30_000) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    espera += 100;
  }
  instantaneaEnCurso = true;
  try {
    conexion().exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  } finally {
    instantaneaEnCurso = false;
  }
}

export function cerrar(): void {
  if (db) {
    db.close();
    db = null;
  }
}

let candadoPesado: Promise<unknown> = Promise.resolve();

export function conCandadoPesado<T>(tarea: () => Promise<T>): Promise<T> {
  const turno = candadoPesado.then(tarea, tarea);
  candadoPesado = turno.catch(() => undefined);
  return turno;
}

export function trabajoPesadoActivo(): boolean {
  return candadoPesado !== Promise.resolve();
}
