type Reloj = { ahora(): number; dormir(ms: number): Promise<void> };

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  try {
    const { haceFaltaMigrar, migrar } = await import("./lib/migrar-a-sqlite");
    if (haceFaltaMigrar()) {
      const informe = migrar(() => undefined);
      console.log(
        `Migración de datos (arranque directo): ${informe.canciones} canciones, ` +
          `${informe.cuentas} cuentas, ${informe.ajustes.length} ajuste(s). ` +
          "Los originales quedan en media/_antes-de-sqlite/.",
      );
    }
  } catch (error) {
    (globalThis as { migracionPendiente?: string }).migracionPendiente =
      error instanceof Error ? error.message : String(error);
    console.error(
      `⚠ Hay datos de la versión anterior que no se pudieron pasar a la nueva base: ` +
        `${(globalThis as { migracionPendiente?: string }).migracionPendiente}. ` +
        "Arranca la radio con el arranque normal (npm start) para terminar el paso.",
    );
  }

  void import("./lib/biblioteca")
    .then(({ recalibrarDuracionesBiblioteca }) =>
      recalibrarDuracionesBiblioteca(),
    )
    .then((actualizadas) => {
      if (actualizadas) {
        console.info(
          `[radio] se precisó la duración de ${actualizadas} canción(es)`,
        );
      }
    })
    .catch((error: unknown) => {
      console.error(
        "[radio] no se pudieron precisar las duraciones de la biblioteca:",
        error instanceof Error ? error.message : String(error),
      );
    });

  try {
    const {
      pinFijoConfigurado,
      hayCuentasActivas,
      pinEstaDesactivado,
      cambiarPinRescate,
      escribirPinSembrado,
    } = await import("./lib/llave-servidor");
    if (
      !pinFijoConfigurado() &&
      !hayCuentasActivas() &&
      !pinEstaDesactivado()
    ) {
      const pinSembrado =
        "radio-" +
        Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join(
          "",
        );
      cambiarPinRescate(pinSembrado);

      escribirPinSembrado(true);
      console.log(
        "\n" +
          "┌─ Primer arranque sin PIN configurado ────────────────────────\n" +
          `│ Para abrir el panel (/acceso) usa este PIN una sola vez:\n` +
          `│     ${pinSembrado}\n` +
          "│ El panel te pedirá cambiarlo enseguida. Guárdalo de este\n" +
          "│ registro: no se vuelve a mostrar. Para fijar el tuyo desde\n" +
          "│ el arranque, ponlo en .env.local como GESTOR_PIN (y arranca\n" +
          "│ con `npm start`, que sí lo carga).\n" +
          "└──────────────────────────────────────────────────────────────\n",
      );
    }
  } catch (error) {
    console.error(
      "⚠ No se pudo sembrar el PIN de rescate del primer arranque:",
      error instanceof Error ? error.message : String(error),
    );
  }

  if (process.env.COPIAS_INTERNAS === "0") {
    console.log(
      "Copias automáticas internas apagadas (COPIAS_INTERNAS=0): usa el script con cron/pm2.",
    );
    return;
  }

  const { tocaCopia, tocaRecuperacion, hacerCopia } =
    await import("./lib/copias-automaticas");

  const reloj: Reloj = {
    ahora: () => Date.now(),
    dormir: (ms) => new Promise((r) => setTimeout(r, ms)),
  };

  setTimeout(async () => {
    try {
      if (tocaRecuperacion()) {
        await hacerCopia("Sistema", { automatica: true });
      }
    } catch (e) {
      console.error(
        "⚠ La copia de recuperación al arrancar no salió:",
        e instanceof Error ? e.message : String(e),
      );
    }

    void minutero(reloj, tocaCopia, hacerCopia);
  }, 5_000).unref?.();
}

async function minutero(
  reloj: Reloj,
  toca: (ahora: number) => boolean,
  hacer: (
    actor: string,
    opts?: { automatica?: boolean },
  ) => Promise<{ ok: boolean }>,
): Promise<void> {
  for (;;) {
    await reloj.dormir(60_000);
    try {
      if (toca(reloj.ahora())) {
        await hacer("Sistema", { automatica: true });
      }
    } catch {}
  }
}
