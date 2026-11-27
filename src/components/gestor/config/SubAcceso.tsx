"use client";

import {
  Check,
  Copy,
  Eye,
  RefreshCw,
  Trash2,
  KeyRound,
  LogOut,
  ShieldCheck,
  Timer,
  UserCircle,
} from "lucide-react";
import { iniciales, type Quien } from "../tipos";
import {
  cuentaAtras,
  DURACIONES,
  type ConfigResp,
  type PinTemporalResp,
} from "./comun";

type Aviso = { tipo: "ok" | "error"; texto: string };

export function SubAcceso({
  quien,
  esDueno,
  config,
  onSalir,
  miNombre,
  setMiNombre,
  miCorreo,
  setMiCorreo,
  miUsuario,
  setMiUsuario,
  miActual,
  setMiActual,
  miNueva,
  setMiNueva,
  manipulandoMiCuenta,
  miCuentaAviso,
  guardarMiCuenta,
  pinTemporal,
  codigoPropio,
  setCodigoPropio,
  duracion,
  setDuracion,
  manipulandoPin,
  avisoPin,
  copiado,
  copiarCodigo,
  tikTak,
  accionPin,
  manipulandoAcceso,
  avisoAcceso,
  confirmarDesactivar,
  setConfirmarDesactivar,
  pinNuevo,
  setPinNuevo,
  pinNuevo2,
  setPinNuevo2,
  accionAcceso,
  reactivarPin,
}: {
  quien: Quien | null;
  esDueno: boolean;
  config: ConfigResp | null;
  onSalir: () => void;
  miNombre: string;
  setMiNombre: (v: string) => void;
  miCorreo: string;
  setMiCorreo: (v: string) => void;
  miUsuario: string;
  setMiUsuario: (v: string) => void;
  miActual: string;
  setMiActual: (v: string) => void;
  miNueva: string;
  setMiNueva: (v: string) => void;
  manipulandoMiCuenta: boolean;
  miCuentaAviso: Aviso | null;
  guardarMiCuenta: () => Promise<void>;
  pinTemporal: PinTemporalResp | null;
  codigoPropio: string;
  setCodigoPropio: (v: string) => void;
  duracion: number;
  setDuracion: (v: number) => void;
  manipulandoPin: boolean;
  avisoPin: Aviso | null;
  copiado: boolean;
  copiarCodigo: () => Promise<void>;
  tikTak: number;
  accionPin: (cuerpo: Record<string, unknown>) => Promise<void>;
  manipulandoAcceso: boolean;
  avisoAcceso: Aviso | null;
  confirmarDesactivar: boolean;
  setConfirmarDesactivar: (v: boolean) => void;
  pinNuevo: string;
  setPinNuevo: (v: string) => void;
  pinNuevo2: string;
  setPinNuevo2: (v: string) => void;
  accionAcceso: (cuerpo: Record<string, unknown>) => Promise<unknown>;
  reactivarPin: () => Promise<void>;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Cuenta y acceso">
      <h2 className="panel-tarjeta-titulo">
        <ShieldCheck aria-hidden="true" />
        Cuenta y acceso
      </h2>

      {quien?.tipo === "cuenta" &&
      quien.rol !== "dueno" &&
      quien.rol !== "administrador" ? (
        <div className="panel-config-pin">
          <p className="panel-config-subtitulo">
            <UserCircle aria-hidden="true" />
            Mi cuenta
          </p>
          {miCuentaAviso ? (
            <p
              className={`panel-config-aviso${miCuentaAviso.tipo === "error" ? " panel-config-aviso-error" : ""}`}
            >
              {miCuentaAviso.texto}
            </p>
          ) : null}
          <div className="panel-edicion">
            <div className="panel-campo">
              <label htmlFor="mi-nombre">Nombre</label>
              <input
                id="mi-nombre"
                value={miNombre}
                onChange={(e) => setMiNombre(e.target.value)}
                maxLength={80}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="mi-correo">Correo (opcional)</label>
              <input
                id="mi-correo"
                type="email"
                autoComplete="email"
                value={miCorreo}
                onChange={(e) => setMiCorreo(e.target.value)}
                placeholder="tu@correo.mx"
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="mi-usuario">Usuario (opcional)</label>
              <input
                id="mi-usuario"
                value={miUsuario}
                onChange={(e) => setMiUsuario(e.target.value)}
                placeholder="tu nombre para entrar"
              />
              <small className="panel-campo-ayuda">
                Pon al menos uno: correo o usuario.
              </small>
            </div>
          </div>
          <div className="panel-edicion">
            <div className="panel-campo">
              <label htmlFor="mi-actual">Tu contraseña actual</label>
              <input
                id="mi-actual"
                type="password"
                autoComplete="current-password"
                value={miActual}
                onChange={(e) => setMiActual(e.target.value)}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="mi-nueva">Contraseña nueva</label>
              <input
                id="mi-nueva"
                type="password"
                autoComplete="new-password"
                value={miNueva}
                onChange={(e) => setMiNueva(e.target.value)}
              />
              <small className="panel-campo-ayuda">
                Deja vacío para no cambiarla.
              </small>
            </div>
            <div className="panel-config-pin-acciones">
              <button
                className="panel-boton panel-boton-primario"
                type="button"
                disabled={manipulandoMiCuenta}
                onClick={() => void guardarMiCuenta()}
              >
                {manipulandoMiCuenta ? "Guardando…" : "Guardar mis datos"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {quien ? (
        <div className="panel-config-sesion">
          {quien.foto ? (
            <img src={quien.foto} alt="" width={48} height={48} />
          ) : (
            <span className="panel-config-avatar" aria-hidden="true">
              {iniciales(quien.nombre)}
            </span>
          )}
          <div>
            <p className="panel-config-nombre">{quien.nombre}</p>
            <p className="panel-config-rol">
              {quien.tipo === "pin"
                ? "Dueño de la radio · PIN de rescate (aún no hay cuentas)"
                : quien.rol === "dueno"
                  ? "Cuenta con poderes de dueño"
                  : "Cuenta colaboradora"}
            </p>
          </div>
          <button className="panel-boton" type="button" onClick={onSalir}>
            <LogOut aria-hidden="true" />
            Salir
          </button>
        </div>
      ) : null}

      <div className="panel-config-pin">
        <p className="panel-config-subtitulo">
          <KeyRound aria-hidden="true" />
          PIN temporal · acceso de solo lectura
        </p>
        <p className="panel-config-nota">
          Genera un código para que alguien <strong>vea</strong> el panel sin
          poder cambiar nada. Tú eliges cuánto tiempo sirve; al caducar, su
          acceso se cierra solo. Regenerarlo o quitarlo cierra al instante los
          accesos que lo usaban — las cuentas no se ven afectadas.
        </p>

        {pinTemporal?.activo ? (
          <div className="panel-pin-temporal-activo">
            <div className="panel-pin-temporal-codigo">
              <Eye aria-hidden="true" />
              <output aria-label="PIN temporal activo">
                {pinTemporal.codigo ?? "••••••"}
              </output>
              <button
                className="panel-icono"
                type="button"
                onClick={() => void copiarCodigo()}
                aria-label="Copiar el PIN"
                title="Copiar"
                disabled={!pinTemporal.codigo}
              >
                {copiado ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="panel-pin-temporal-datos" key={tikTak}>
              <Timer aria-hidden="true" />
              Expira en <strong>{cuentaAtras(pinTemporal.expiraISO)}</strong>
              {pinTemporal.expiraISO
                ? ` · ${new Date(pinTemporal.expiraISO).toLocaleString("es-MX")}`
                : ""}
              {pinTemporal.creadoPor
                ? ` · lo generó ${pinTemporal.creadoPor}`
                : ""}
            </p>
            <div className="panel-config-pin-acciones">
              <button
                className="panel-boton"
                type="button"
                disabled={manipulandoPin}
                onClick={() =>
                  void accionPin({
                    accion: "generarPinTemporal",
                    horas: duracion,
                  })
                }
              >
                <RefreshCw aria-hidden="true" />
                {manipulandoPin ? "Generando…" : "Regenerar"}
              </button>
              <button
                className="panel-boton panel-boton-peligro"
                type="button"
                disabled={manipulandoPin}
                onClick={() => void accionPin({ accion: "quitarPinTemporal" })}
              >
                <Trash2 aria-hidden="true" />
                Quitar y cerrar invitados
              </button>
            </div>
          </div>
        ) : (
          <div className="panel-edicion">
            <div className="panel-campo">
              <label htmlFor="pin-duracion">¿Cuánto sirve el PIN?</label>
              <select
                id="pin-duracion"
                value={duracion}
                onChange={(e) => setDuracion(Number(e.target.value))}
              >
                {DURACIONES.map((d) => (
                  <option key={d.horas} value={d.horas}>
                    {d.etiqueta}
                  </option>
                ))}
              </select>
            </div>
            <div className="panel-campo">
              <label htmlFor="pin-codigo">Código propio (opcional)</label>
              <input
                id="pin-codigo"
                type="text"
                value={codigoPropio}
                onChange={(e) => setCodigoPropio(e.target.value.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={12}
                placeholder="Si lo dejas vacío, se genera solo"
              />
            </div>
            <div className="panel-config-pin-acciones">
              <button
                className="panel-boton panel-boton-primario"
                type="button"
                disabled={manipulandoPin}
                onClick={() =>
                  void accionPin({
                    accion: "generarPinTemporal",
                    horas: duracion,
                    codigo: codigoPropio || undefined,
                  })
                }
              >
                <KeyRound aria-hidden="true" />
                {manipulandoPin ? "Generando…" : "Generar PIN temporal"}
              </button>
            </div>
          </div>
        )}

        {avisoPin ? (
          <p
            className={`panel-config-aviso${avisoPin.tipo === "error" ? " panel-config-aviso-error" : ""}`}
          >
            {avisoPin.texto}
          </p>
        ) : (
          <p className="panel-config-nota">
            El código se guarda cifrado en el servidor y aquí lo puedes volver a
            ver y copiar. Para administrar la radio siempre hace falta cuenta y
            contraseña: el PIN nunca da permisos de cambio.
          </p>
        )}
      </div>

      {esDueno ? (
        <div className="panel-config-pin">
          <p className="panel-config-subtitulo">
            <ShieldCheck aria-hidden="true" />
            PIN de rescate · acceso del dueño
          </p>

          {config?.pinDesactivado ? (
            <>
              <p className="panel-config-nota">
                El PIN está <strong>desactivado</strong>: no abre nada. Para
                administrar la radio solo sirven las cuentas con contraseña.
              </p>
              <div className="panel-edicion">
                <div className="panel-campo">
                  <label htmlFor="pin-reactivar-1">PIN nuevo (reactivar)</label>
                  <input
                    id="pin-reactivar-1"
                    type="password"
                    autoComplete="new-password"
                    value={pinNuevo}
                    onChange={(e) => setPinNuevo(e.target.value)}
                  />
                </div>
                <div className="panel-campo">
                  <label htmlFor="pin-reactivar-2">Confirma el PIN nuevo</label>
                  <input
                    id="pin-reactivar-2"
                    type="password"
                    autoComplete="new-password"
                    value={pinNuevo2}
                    onChange={(e) => setPinNuevo2(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void reactivarPin();
                    }}
                  />
                </div>
                <div className="panel-config-pin-acciones">
                  <button
                    className="panel-boton panel-boton-primario"
                    type="button"
                    disabled={manipulandoAcceso || !pinNuevo || !pinNuevo2}
                    onClick={() => void reactivarPin()}
                  >
                    <KeyRound aria-hidden="true" />
                    {manipulandoAcceso
                      ? "Guardando…"
                      : "Reactivar con este PIN"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="panel-config-nota">
                El PIN de rescate solo abre <strong>como dueño</strong> mientras
                no haya cuentas activas.{" "}
                {config?.pinPersonalizado
                  ? "Ahora usas un PIN personalizado: el inicial del servidor ya no vale."
                  : "Todavía vale el PIN inicial de la instalación (cámbialo la primera vez que entres)."}{" "}
                {(config?.cuentasDuenoActivas ?? 0) > 0
                  ? "Al desactivarlo, ese PIN deja de abrir el panel para siempre."
                  : "Crea primero una cuenta de dueño: sin ella el panel no te deja desactivarlo."}
              </p>
              <div className="panel-config-pin-acciones">
                {confirmarDesactivar ? (
                  <span className="panel-confirmar">
                    ¿Apagar el PIN?
                    <button
                      className="panel-boton panel-boton-peligro"
                      type="button"
                      disabled={manipulandoAcceso}
                      onClick={() => {
                        setConfirmarDesactivar(false);
                        void accionAcceso({ accion: "desactivarPin" });
                      }}
                    >
                      Sí, desactivar
                    </button>
                    <button
                      className="panel-boton"
                      type="button"
                      onClick={() => setConfirmarDesactivar(false)}
                    >
                      No
                    </button>
                  </span>
                ) : (
                  <button
                    className="panel-boton panel-boton-peligro"
                    type="button"
                    disabled={manipulandoAcceso}
                    onClick={() => setConfirmarDesactivar(true)}
                  >
                    <Trash2 aria-hidden="true" />
                    Desactivar el PIN
                  </button>
                )}
              </div>
            </>
          )}

          <p className="panel-config-subtitulo">
            <Eye aria-hidden="true" />
            Acceso de lectura con el PIN (invitado)
          </p>
          <div className="panel-campo panel-campo-check">
            <label htmlFor="pin-lectura">
              <input
                id="pin-lectura"
                type="checkbox"
                checked={config?.pinLecturaActiva === true}
                disabled={
                  manipulandoAcceso ||
                  config?.pinLecturaFijadaPorEntorno === true ||
                  config?.pinDesactivado === true
                }
                onChange={(e) =>
                  void accionAcceso({
                    accion: "pinLectura",
                    activar: e.target.checked,
                  })
                }
              />
              El PIN abre el panel como invitado de solo lectura
            </label>
          </div>
          <p className="panel-config-nota">
            {config?.pinLecturaFijadaPorEntorno
              ? "Este ajuste lo controla quien administra tu servidor. Si necesitas cambiarlo, pídeselo. "
              : "Apagado por defecto. Solo funciona con cuentas activas y el PIN sin desactivar. "}
            El acceso de invitado dura {config?.espectadorHoras ?? 24} h y se
            cierra solo si cambias el PIN o mueves este interruptor.
          </p>

          {avisoAcceso ? (
            <p
              className={`panel-config-aviso${avisoAcceso.tipo === "error" ? " panel-config-aviso-error" : ""}`}
            >
              {avisoAcceso.texto}
            </p>
          ) : null}
        </div>
      ) : null}

      {!esDueno ? (
        <p className="panel-config-nota">
          La contraseña de tu cuenta la cambia el dueño desde el apartado
          Cuentas.
        </p>
      ) : null}
    </section>
  );
}
