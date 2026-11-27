import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { conexion } from "./db";
import { registrarEvento } from "./auditoria";

const ARCHIVO_DB = path.join(process.cwd(), "media", "radio.db");

function verificarInstantanea(ruta: string): boolean {
  const prueba = new DatabaseSync(ruta, { readOnly: true });
  try {
    const chequeo = prueba.prepare("PRAGMA quick_check").get() as {
      quick_check: string;
    };
    if (chequeo.quick_check !== "ok") return false;
    const tablas = prueba
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[];
    const nombres = new Set(tablas.map((t) => t.name));
    for (const esperada of [
      "ajustes",
      "canciones",
      "letras",
      "albumes",
      "cuentas",
      "auditoria",
      "oyentes",
      "aire",
    ]) {
      if (!nombres.has(esperada)) return false;
    }
    return true;
  } finally {
    prueba.close();
  }
}

export function apartarInstantanea(datos: Buffer): void {
  const temporal = `${ARCHIVO_DB}.instantanea-entrante`;
  fs.writeFileSync(temporal, datos);
  try {
    if (!verificarInstantanea(temporal)) {
      fs.rmSync(temporal, { force: true });
      registrarEvento(
        "Restauración de copia",
        "La copia incluía una instantánea que no cuadra: se descartó",
      );
      return;
    }

    try {
      conexion().exec("PRAGMA wal_checkpoint(TRUNCATE)");
      const respaldoVivo = `${ARCHIVO_DB}.antes-de-restaurar`;
      if (fs.existsSync(respaldoVivo)) fs.rmSync(respaldoVivo, { force: true });
      conexion().exec(`VACUUM INTO '${respaldoVivo.replace(/'/g, "''")}'`);
    } catch {}
    fs.renameSync(temporal, `${ARCHIVO_DB}.instantancia-de-la-copia`);
    try {
      fs.rmSync(`${ARCHIVO_DB}-wal`, { force: true });
      fs.rmSync(`${ARCHIVO_DB}-shm`, { force: true });
    } catch {}
    registrarEvento(
      "Restauración de copia",
      "Red de seguridad lista: base previa e instantánea de la copia apartadas",
    );
  } finally {
    try {
      fs.rmSync(temporal, { force: true });
    } catch {}
  }
}

