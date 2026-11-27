"use client";

import {
  CalendarClock,
  CalendarX,
  Check,
  Eye,
  EyeOff,
  Palette,
  Radio,
  Ticket,
} from "lucide-react";
import {
  BOTONES_RADIO,
  FESTIVAL_DEFECTO,
  mensajeCompartirDe,
  type BotonRadioId,
  type FestivalDatos,
} from "@/lib/festival";
import {
  MODOS_EVENTO,
  ICONOS_BOTON,
  ZONAS_HORARIAS,
  type ConfigResp,
} from "./comun";

type Aviso = { tipo: "ok" | "error"; texto: string };

export function SubEvento({
  config,
  datosFestival,
  cambiarFestival,
  festivalCargado,
  isoAInput,
  inputAIso,
  alternarBotonRadio,
  guardandoFestival,
  avisoFestival,
  guardarDatosFestival,
  miniPreviaAbierta,
  setMiniPreviaAbierta,
}: {
  config: ConfigResp | null;
  datosFestival: FestivalDatos;
  cambiarFestival: (cambios: Partial<FestivalDatos>) => void;
  festivalCargado: boolean;
  isoAInput: (iso: string) => string;
  inputAIso: (v: string) => string;
  alternarBotonRadio: (id: BotonRadioId) => void;
  guardandoFestival: boolean;
  avisoFestival: Aviso | null;
  guardarDatosFestival: () => Promise<void>;
  miniPreviaAbierta: boolean;
  setMiniPreviaAbierta: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  return (
    <section className="panel-tarjeta" aria-label="Sitio y evento">
      <h2 className="panel-tarjeta-titulo">
        <Palette aria-hidden="true" />
        Sitio y evento
      </h2>
      <p className="panel-config-nota">
        Los datos del evento que ve el oyente: nombre, fechas, sede y enlaces de
        boletos. El logo, el cartel y los colores de la radio se editan en
        «Apariencia». Un campo vacío usa el valor de siempre; los cambios
        aparecen en la radio en un minuto, sin recargar.
      </p>
      <p className="panel-config-nota">
        {datosFestival.modoEvento === "evento"
          ? "Modo con evento: boletos y redes a la vista."
          : datosFestival.modoEvento === "sin-evento"
            ? `Modo sin evento: en lugar de boletos, el mensaje «${datosFestival.mensajeSinEvento || "Próxima edición pronto"}».`
            : "Sección de boletos oculta: ni enlace ni mensaje en la radio."}{" "}
        Los campos que no aplican al modo se esconden; su valor guardado sigue
        ahí para cuando vuelvas a necesitarlo.
      </p>

      {festivalCargado ? (
        <>
          <p className="panel-config-subtitulo">
            <CalendarClock aria-hidden="true" />
            Modo del evento
          </p>
          <div
            className="panel-modo-segmento"
            role="radiogroup"
            aria-label="Modo del evento"
          >
            {MODOS_EVENTO.map((modo) => {
              const Icono = modo.icono;
              const activa = datosFestival.modoEvento === modo.valor;
              return (
                <button
                  key={modo.valor}
                  type="button"
                  role="radio"
                  aria-checked={activa}
                  onClick={() => cambiarFestival({ modoEvento: modo.valor })}
                >
                  <span className="panel-modo-cabecera">
                    <Icono aria-hidden="true" className={modo.claseIcono} />
                    {modo.titulo}
                  </span>
                  <span>{modo.descripcion}</span>
                </button>
              );
            })}
          </div>
          <p className="panel-config-nota">
            El modo elegido manda sobre los boletos de la radio; la fecha del
            evento sigue como información para el resto del sitio.
          </p>

          <div className="panel-edicion">
            <div className="panel-campo">
              <label htmlFor="fest-nombre">Nombre del festival</label>
              <input
                id="fest-nombre"
                type="text"
                value={datosFestival.nombre}
                onChange={(e) => cambiarFestival({ nombre: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-subtitulo">Subtítulo</label>
              <input
                id="fest-subtitulo"
                type="text"
                value={datosFestival.subtitulo}
                onChange={(e) => cambiarFestival({ subtitulo: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-edicion">Edición</label>
              <input
                id="fest-edicion"
                type="text"
                value={datosFestival.edicion}
                onChange={(e) => cambiarFestival({ edicion: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-fase">Fase de boletos</label>
              <input
                id="fest-fase"
                type="text"
                value={datosFestival.fase}
                onChange={(e) => cambiarFestival({ fase: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-fechas">Fechas (texto que se ve)</label>
              <input
                id="fest-fechas"
                type="text"
                value={datosFestival.fechas}
                onChange={(e) => cambiarFestival({ fechas: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-fecha-iso">Fecha y hora del evento</label>
              <input
                id="fest-fecha-iso"
                type="datetime-local"
                value={isoAInput(datosFestival.fechaISO)}
                onChange={(e) =>
                  cambiarFestival({ fechaISO: inputAIso(e.target.value) })
                }
              />
              <small className="panel-campo-ayuda">
                Fecha del evento para el sitio. El modo de arriba decide los
                boletos; si nunca se elige modo, la fecha activa el evento por
                24 h (como siempre).
              </small>
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-lugar">Sede</label>
              <input
                id="fest-lugar"
                type="text"
                value={datosFestival.lugar}
                onChange={(e) => cambiarFestival({ lugar: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-direccion">Dirección</label>
              <input
                id="fest-direccion"
                type="text"
                value={datosFestival.direccion}
                onChange={(e) => cambiarFestival({ direccion: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-ciudad">Ciudad</label>
              <input
                id="fest-ciudad"
                type="text"
                value={datosFestival.ciudad}
                onChange={(e) => cambiarFestival({ ciudad: e.target.value })}
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-titulo">
                Título largo (compartir/historia)
              </label>
              <input
                id="fest-titulo"
                type="text"
                value={datosFestival.titulo}
                onChange={(e) => cambiarFestival({ titulo: e.target.value })}
              />
            </div>
          </div>

          <div
            className="panel-revela"
            data-abierto={datosFestival.modoEvento === "evento"}
          >
            <div className="panel-revela-caja">
              <p className="panel-config-subtitulo">
                <Ticket aria-hidden="true" />
                Boletos
              </p>
              <div className="panel-edicion">
                <div className="panel-campo">
                  <label htmlFor="fest-boletos">Enlace de boletos</label>
                  <input
                    id="fest-boletos"
                    type="url"
                    value={datosFestival.urlBoletos}
                    onChange={(e) =>
                      cambiarFestival({ urlBoletos: e.target.value })
                    }
                  />
                </div>
                <div className="panel-campo">
                  <label htmlFor="fest-etiqueta-boletos">
                    Texto del botón de boletos
                  </label>
                  <input
                    id="fest-etiqueta-boletos"
                    type="text"
                    value={datosFestival.etiquetaBoletos}
                    onChange={(e) =>
                      cambiarFestival({ etiquetaBoletos: e.target.value })
                    }
                  />
                </div>
                <div className="panel-campo">
                  <label htmlFor="fest-zona">Zona horaria de la radio</label>
                  <input
                    id="fest-zona"
                    type="text"
                    list="fest-zonas"
                    value={datosFestival.zonaHoraria ?? ""}
                    placeholder="America/Mazatlan"
                    onChange={(e) =>
                      cambiarFestival({ zonaHoraria: e.target.value })
                    }
                  />
                  <datalist id="fest-zonas">
                    {ZONAS_HORARIAS.map((zona) => (
                      <option key={zona} value={zona} />
                    ))}
                  </datalist>
                  <p className="panel-config-nota">
                    La hora local de la radio: decide el silencio nocturno y las
                    horas que se anuncian. Déjala vacía para la de siempre.
                  </p>
                </div>
                <div className="panel-campo">
                  <label htmlFor="fest-boletos-texto">
                    Texto de boletos (Sobre)
                  </label>
                  <input
                    id="fest-boletos-texto"
                    type="text"
                    value={datosFestival.sobreBoletos}
                    onChange={(e) =>
                      cambiarFestival({ sobreBoletos: e.target.value })
                    }
                  />
                </div>
                <div className="panel-campo panel-campo-completo">
                  <label htmlFor="fest-boletos-parrafo">
                    Texto de la hoja de boletos
                  </label>
                  <textarea
                    id="fest-boletos-parrafo"
                    rows={3}
                    value={datosFestival.textoBoletos}
                    placeholder="La invitación que verá el oyente dentro de la hoja de boletos (vacío = no aparece ninguno)."
                    onChange={(e) =>
                      cambiarFestival({ textoBoletos: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          <div
            className="panel-revela"
            data-abierto={datosFestival.modoEvento === "sin-evento"}
          >
            <div className="panel-revela-caja">
              <p className="panel-config-subtitulo">
                <CalendarX aria-hidden="true" />
                Mensaje sin evento
              </p>
              <div className="panel-edicion">
                <div className="panel-campo">
                  <label htmlFor="fest-sin-evento">Mensaje sin evento</label>
                  <input
                    id="fest-sin-evento"
                    type="text"
                    value={datosFestival.mensajeSinEvento}
                    onChange={(e) =>
                      cambiarFestival({ mensajeSinEvento: e.target.value })
                    }
                  />
                  <small className="panel-campo-ayuda">
                    Ocupa el lugar del botón de boletos en la radio.
                  </small>
                </div>
              </div>
            </div>
          </div>

          <p className="panel-config-subtitulo">
            <Eye aria-hidden="true" />
            Botones de la radio
          </p>
          <ul className="panel-botones-radio">
            {BOTONES_RADIO.map((boton) => {
              const visible = !(datosFestival.botonesOcultos ?? []).includes(
                boton.id,
              );
              const { icono: Icono, clase } = ICONOS_BOTON[boton.id];
              return (
                <li
                  key={boton.id}
                  className={`panel-boton-radio${visible ? "" : " panel-boton-radio-oculto"}`}
                >
                  <Icono
                    aria-hidden="true"
                    className={visible ? clase : undefined}
                  />
                  <span className="panel-boton-radio-info">
                    <strong>{boton.etiqueta}</strong>
                    <span>
                      {visible ? "Visible en la radio" : "Oculto en la radio"}
                    </span>
                  </span>
                  <button
                    className="panel-icono"
                    type="button"
                    aria-pressed={visible}
                    aria-label={`${visible ? "Ocultar" : "Mostrar"}: ${boton.etiqueta}`}
                    title={visible ? "Ocultar" : "Mostrar"}
                    onClick={() => alternarBotonRadio(boton.id)}
                  >
                    {visible ? (
                      <Eye aria-hidden="true" />
                    ) : (
                      <EyeOff aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="panel-config-nota">
            Un botón oculto desaparece de la tarjeta de la radio; su hoja
            (letra, cartel o Sobre) queda inaccesible desde ahí. El botón de
            boletos lo manda el modo del evento de arriba.
          </p>

          <p className="panel-config-subtitulo">
            <Radio aria-hidden="true" />
            Textos y compartir
          </p>
          <div className="panel-edicion">
            {[0, 1, 2].map((i) => (
              <div className="panel-campo panel-campo-completo" key={i}>
                <label htmlFor={`fest-parrafo-${i}`}>
                  Sobre · párrafo {i + 1}
                  {i > 0 ? " (opcional)" : ""}
                </label>
                <textarea
                  id={`fest-parrafo-${i}`}
                  rows={6}
                  value={datosFestival.sobreParrafos[i] ?? ""}
                  placeholder={
                    i === 0
                      ? "La historia de tu radio, tal como quieres que la lea quien la visite…"
                      : ""
                  }
                  disabled={config?.acercaBloqueado === true}
                  onChange={(e) => {
                    const parrafos = [...datosFestival.sobreParrafos];
                    parrafos[i] = e.target.value;
                    cambiarFestival({ sobreParrafos: parrafos });
                  }}
                />
              </div>
            ))}
            <div className="panel-campo panel-campo-completo">
              <label htmlFor="fest-mensaje">Mensaje para compartir</label>
              <textarea
                id="fest-mensaje"
                rows={4}
                value={datosFestival.mensajeCompartir}
                placeholder="Mi Festival De Música — 12 ENE 2027 · Mi sede…"
                onChange={(e) =>
                  cambiarFestival({ mensajeCompartir: e.target.value })
                }
              />
            </div>
            <div className="panel-campo">
              <label htmlFor="fest-sitio">URL pública de la radio</label>
              <input
                id="fest-sitio"
                type="url"
                value={datosFestival.sitioUrl}
                placeholder="https://tu-radio.mx"
                onChange={(e) => cambiarFestival({ sitioUrl: e.target.value })}
              />
              <small className="panel-campo-ayuda">
                La que se usa al compartir y en la imagen para redes (og:image).
                Vacía = la dirección con la que entren.
              </small>
            </div>
          </div>

          <div className="panel-previa-barra">
            <button
              className="panel-boton panel-boton-sm"
              type="button"
              aria-expanded={miniPreviaAbierta}
              aria-controls="mini-vista-previa"
              onClick={() => setMiniPreviaAbierta((v) => !v)}
            >
              {miniPreviaAbierta ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
              {miniPreviaAbierta
                ? "Ocultar la vista previa del texto"
                : "Ver vista previa del texto"}
            </button>
          </div>
          {miniPreviaAbierta ? (
            <div className="panel-vista-previa" id="mini-vista-previa">
              <p className="panel-vista-previa-titulo">
                <Eye aria-hidden="true" />
                Vista previa — así se verá en la radio (aún sin guardar)
              </p>
              <div
                className="panel-vista-previa-radio"
                style={{} as React.CSSProperties}
              >
                <h3 className="panel-vista-previa-nombre">
                  Sobre {datosFestival.nombre || FESTIVAL_DEFECTO.nombre}
                </h3>
                {(datosFestival.sobreParrafos.some((p) => p.trim())
                  ? datosFestival.sobreParrafos.filter((p) => p.trim())
                  : FESTIVAL_DEFECTO.sobreParrafos
                ).map((p, i) => (
                  <p key={i} className="fugatti-sobre-parrafo">
                    {p}
                  </p>
                ))}
                <div className="fugatti-sobre-fecha">
                  <span className="fugatti-sobre-dia">
                    {datosFestival.fechas || FESTIVAL_DEFECTO.fechas}
                  </span>
                  <span className="fugatti-sobre-sede">
                    {datosFestival.lugar || FESTIVAL_DEFECTO.lugar}
                  </span>
                  <span className="fugatti-sobre-ciudad">
                    {datosFestival.ciudad || FESTIVAL_DEFECTO.ciudad}
                  </span>
                </div>
                {datosFestival.modoEvento === "oculto" ? (
                  <p className="panel-vista-previa-oculto">
                    (La sección de boletos no aparece en la radio)
                  </p>
                ) : (
                  <div className="fugatti-boletos-fase">
                    <span className="fugatti-fase-punto" aria-hidden="true" />
                    {datosFestival.modoEvento === "evento"
                      ? datosFestival.sobreBoletos ||
                        FESTIVAL_DEFECTO.sobreBoletos
                      : datosFestival.mensajeSinEvento ||
                        FESTIVAL_DEFECTO.mensajeSinEvento}
                  </div>
                )}
              </div>
              <div className="panel-vista-previa-compartir">
                <strong>
                  {mensajeCompartirDe(datosFestival) ||
                    "(sin texto: se arma con lo de arriba)"}
                </strong>
                <span>
                  {datosFestival.sitioUrl ||
                    "https://tu-radio (la dirección con la que entren)"}
                </span>
              </div>
            </div>
          ) : null}

          <div className="panel-config-pin-acciones">
            <button
              className="panel-boton panel-boton-primario"
              type="button"
              disabled={guardandoFestival}
              onClick={() => void guardarDatosFestival()}
            >
              <Check aria-hidden="true" />
              {guardandoFestival ? "Guardando…" : "Guardar datos del festival"}
            </button>
          </div>

          {avisoFestival ? (
            <p
              className={`panel-config-aviso${avisoFestival.tipo === "error" ? " panel-config-aviso-error" : ""}`}
            >
              {avisoFestival.texto}
            </p>
          ) : null}
        </>
      ) : (
        <p className="panel-espera-linea">Cargando los datos del festival…</p>
      )}
    </section>
  );
}
