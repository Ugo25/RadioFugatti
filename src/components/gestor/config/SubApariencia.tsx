"use client";

import {
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutList,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Smartphone,
  Sun,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  CARTEL_IMAGEN as CARTEL_POR_DEFECTO,
  FESTIVAL_DEFECTO,
  type FestivalDatos,
} from "@/lib/festival";
import { aplicarTemaPanel } from "./comun";

type Aviso = { tipo: "ok" | "error"; texto: string };

export function SubApariencia({
  datosFestival,
  cambiarFestival,
  guardandoFestival,
  avisoFestival,
  subirImagenFestival,
  entradaLogo,
  entradaLogoHeader,
  entradaCartel,
  guardarDatosFestival,
  logoPanel,
  lateral,
  setLateral,
  denso,
  setDenso,
  tema,
  setTema,
  previaAbierta,
  setPreviaAbierta,
  previaAncho,
  setPreviaAncho,
  previaSello,
  setPreviaSello,
}: {
  datosFestival: FestivalDatos;
  cambiarFestival: (cambios: Partial<FestivalDatos>) => void;
  guardandoFestival: boolean;
  avisoFestival: Aviso | null;
  subirImagenFestival: (
    cual: "logo" | "cartel" | "logo-header",
    archivo: File,
  ) => Promise<void>;
  entradaLogo: React.RefObject<HTMLInputElement | null>;
  entradaLogoHeader: React.RefObject<HTMLInputElement | null>;
  entradaCartel: React.RefObject<HTMLInputElement | null>;
  guardarDatosFestival: () => Promise<void>;
  logoPanel?: string;
  lateral: "abierto" | "cerrado";
  setLateral: (v: "abierto" | "cerrado") => void;
  denso: boolean;
  setDenso: (v: boolean) => void;
  tema: "oscuro" | "claro";
  setTema: (v: "oscuro" | "claro") => void;
  previaAbierta: boolean;
  setPreviaAbierta: React.Dispatch<React.SetStateAction<boolean>>;
  previaAncho: "movil" | "escritorio";
  setPreviaAncho: (v: "movil" | "escritorio") => void;
  previaSello: number;
  setPreviaSello: (v: number) => void;
}) {
  const aplicarLateral = (valor: "abierto" | "cerrado") => {
    setLateral(valor);
    document.documentElement.classList.toggle(
      "panel-lateral-cerrado",
      valor === "cerrado",
    );
    window.dispatchEvent(new CustomEvent("fugatti-lateral", { detail: valor }));
    try {
      localStorage.setItem("fugatti-panel-lateral", valor);
    } catch {}
  };
  const aplicarDenso = (valor: boolean) => {
    setDenso(valor);
    document.documentElement.classList.toggle("panel-denso", valor);
    try {
      localStorage.setItem("fugatti-panel-denso", valor ? "1" : "0");
    } catch {}
  };
  const aplicarTema = (valor: "oscuro" | "claro") => {
    setTema(valor);
    aplicarTemaPanel(valor);
    try {
      localStorage.setItem("fugatti-panel-tema", valor);
    } catch {}
  };

  return (
    <section className="panel-tarjeta" aria-label="Apariencia">
      <h2 className="panel-tarjeta-titulo">
        <Palette aria-hidden="true" />
        Apariencia
      </h2>

      <div className="panel-config-fila">
        <div>
          <p className="panel-config-fila-titulo">Tema del panel</p>
          <p className="panel-config-fila-nota">
            Negro de serie; el blanco para el detalle a plena luz.
          </p>
        </div>
        <div
          className="panel-config-segmento"
          role="radiogroup"
          aria-label="Tema del panel"
        >
          <button
            type="button"
            role="radio"
            aria-checked={tema === "oscuro"}
            className={
              tema === "oscuro" ? "panel-config-segmento-activa" : undefined
            }
            onClick={() => aplicarTema("oscuro")}
          >
            <Moon aria-hidden="true" />
            Negro
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={tema === "claro"}
            className={
              tema === "claro" ? "panel-config-segmento-activa" : undefined
            }
            onClick={() => aplicarTema("claro")}
          >
            <Sun aria-hidden="true" />
            Blanco
          </button>
        </div>
      </div>

      <div className="panel-config-fila">
        <div>
          <p className="panel-config-fila-titulo">Barra lateral</p>
          <p className="panel-config-fila-nota">
            Expandida o solo el riel de iconos.
          </p>
        </div>
        <div
          className="panel-config-segmento"
          role="radiogroup"
          aria-label="Barra lateral"
        >
          <button
            type="button"
            role="radio"
            aria-checked={lateral === "abierto"}
            className={
              lateral === "abierto" ? "panel-config-segmento-activa" : undefined
            }
            onClick={() => aplicarLateral("abierto")}
          >
            <LayoutList aria-hidden="true" />
            Expandida
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={lateral === "cerrado"}
            className={
              lateral === "cerrado" ? "panel-config-segmento-activa" : undefined
            }
            onClick={() => aplicarLateral("cerrado")}
          >
            <Table2 aria-hidden="true" />
            Riel
          </button>
        </div>
      </div>

      <div className="panel-config-fila">
        <div>
          <p className="panel-config-fila-titulo">Lista compacta</p>
          <p className="panel-config-fila-nota">
            Menos aire entre canciones: caben más filas de un vistazo.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={denso}
          className={`panel-config-switch${denso ? " panel-config-switch-activo" : ""}`}
          onClick={() => aplicarDenso(!denso)}
          aria-label="Lista compacta"
        >
          <span aria-hidden="true" />
        </button>
      </div>
      <p className="panel-config-subtitulo">
        <ImageIcon aria-hidden="true" />
        Apariencia de la radio
      </p>
      <p className="panel-config-subtitulo">
        <ImageIcon aria-hidden="true" />
        Logo y cartel
      </p>
      <div className="panel-edicion">
        <div className="panel-campo">
          <label>Logo (pestaña y compartir)</label>
          <div className="panel-config-imagen">
            {datosFestival.logoUrl || logoPanel ? (
              <img
                src={datosFestival.logoUrl || logoPanel}
                alt="Logo actual"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <span
                className="panel-config-imagen-hueco"
                aria-label="Sin logo todavía"
              >
                {FESTIVAL_DEFECTO.nombre.charAt(0) || "R"}
              </span>
            )}
            <input
              ref={entradaLogo}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = "";
                if (archivo) void subirImagenFestival("logo", archivo);
              }}
            />
            <button
              className="panel-boton"
              type="button"
              onClick={() => entradaLogo.current?.click()}
            >
              <Upload aria-hidden="true" />
              Subir logo
            </button>
            {datosFestival.logoUrl ? (
              <button
                className="panel-boton panel-boton-peligro"
                type="button"
                onClick={() => cambiarFestival({ logoUrl: "" })}
              >
                <Trash2 aria-hidden="true" />
                Usar el de siempre
              </button>
            ) : null}
          </div>
          <small className="panel-campo-ayuda">
            JPG, PNG o WebP · hasta 8 MB.
          </small>
        </div>
        <div className="panel-campo">
          <label>Logotipo horizontal (texto grande)</label>
          <div className="panel-config-imagen">
            {datosFestival.logoHeaderUrl ? (
              <img
                src={datosFestival.logoHeaderUrl}
                alt="Logotipo del encabezado"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <span className="panel-pill">Texto grande</span>
            )}
            <input
              ref={entradaLogoHeader}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = "";
                if (archivo) void subirImagenFestival("logo-header", archivo);
              }}
            />
            <button
              className="panel-boton"
              type="button"
              onClick={() => entradaLogoHeader.current?.click()}
            >
              <Upload aria-hidden="true" />
              Subir logotipo
            </button>
            {datosFestival.logoHeaderUrl ? (
              <button
                className="panel-boton panel-boton-peligro"
                type="button"
                onClick={() => cambiarFestival({ logoHeaderUrl: "" })}
              >
                <Trash2 aria-hidden="true" />
                Volver al texto
              </button>
            ) : null}
          </div>
          <small className="panel-campo-ayuda">
            Imagen horizontal (p. ej. 3:1) que reemplaza el nombre del
            encabezado; sin ella, el texto grande con la fuente de la
            instalación. JPG, PNG o WebP · hasta 8 MB.
          </small>
        </div>
        <div className="panel-campo">
          <label>Cartel (hoja del cartel)</label>
          <div className="panel-config-imagen">
            {datosFestival.cartelUrl || CARTEL_POR_DEFECTO ? (
              <img
                src={datosFestival.cartelUrl || CARTEL_POR_DEFECTO}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                alt="Cartel actual"
              />
            ) : (
              <span
                className="panel-config-imagen-hueco"
                aria-label="Sin cartel todavía"
              >
                Cartel
              </span>
            )}
            <input
              ref={entradaCartel}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = "";
                if (archivo) void subirImagenFestival("cartel", archivo);
              }}
            />
            <button
              className="panel-boton"
              type="button"
              onClick={() => entradaCartel.current?.click()}
            >
              <Upload aria-hidden="true" />
              Subir cartel
            </button>
            {datosFestival.cartelUrl ? (
              <button
                className="panel-boton panel-boton-peligro"
                type="button"
                onClick={() => cambiarFestival({ cartelUrl: "" })}
              >
                <Trash2 aria-hidden="true" />
                Usar el de siempre
              </button>
            ) : null}
          </div>
          <small className="panel-campo-ayuda">
            JPG, PNG o WebP · hasta 8 MB.
          </small>
        </div>
        <div className="panel-campo panel-campo-completo">
          <label htmlFor="fest-cartel-enlace">Enlace "Ir al cartel"</label>
          <input
            id="fest-cartel-enlace"
            type="url"
            value={datosFestival.urlCartel}
            placeholder="https://… (donde vive tu cartel publicado)"
            onChange={(e) => cambiarFestival({ urlCartel: e.target.value })}
          />
          <small className="panel-campo-ayuda">
            El enlace del botón de la hoja "Ver el cartel". Vacío = usa la red
            "Cartel" de la sección Redes; sin ninguna de las dos, la hoja no
            lleva botón de enlace.
          </small>
        </div>
      </div>

      <p className="panel-config-subtitulo">
        <Palette aria-hidden="true" />
        Colores
      </p>
      <div className="panel-edicion">
        <div className="panel-campo">
          <label htmlFor="fest-color-acento">
            Color de acento (textos claros)
          </label>
          <div className="panel-config-color">
            <input
              id="fest-color-acento"
              type="color"
              value={datosFestival.colorAcento || "#f5f5f2"}
              onChange={(e) => cambiarFestival({ colorAcento: e.target.value })}
            />
            <span>
              {datosFestival.colorAcento || "el de siempre (#f5f5f2)"}
            </span>
            {datosFestival.colorAcento ? (
              <button
                className="panel-icono"
                type="button"
                title="Quitar color"
                aria-label="Quitar color de acento"
                onClick={() => cambiarFestival({ colorAcento: "" })}
              >
                <Trash2 aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="panel-config-pin-acciones">
        <button
          className="panel-boton panel-boton-primario"
          type="button"
          disabled={guardandoFestival}
          onClick={() => void guardarDatosFestival()}
        >
          <Check aria-hidden="true" />
          {guardandoFestival ? "Guardando…" : "Guardar apariencia"}
        </button>
      </div>

      {avisoFestival ? (
        <p
          className={`panel-config-aviso${avisoFestival.tipo === "error" ? " panel-config-aviso-error" : ""}`}
          role="status"
        >
          {avisoFestival.texto}
        </p>
      ) : null}

      <p className="panel-config-subtitulo">
        <Eye aria-hidden="true" />
        Vista previa de la radio
      </p>
      <div className="panel-previa-barra">
        <button
          className="panel-boton panel-boton-sm"
          type="button"
          aria-expanded={previaAbierta}
          aria-controls="vista-previa-radio"
          onClick={() => setPreviaAbierta((v) => !v)}
        >
          {previaAbierta ? (
            <EyeOff aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
          {previaAbierta ? "Ocultar vista previa" : "Ver vista previa"}
        </button>
        {previaAbierta ? (
          <>
            <div
              className="panel-config-segmento"
              role="radiogroup"
              aria-label="Ancho de la vista previa"
            >
              <button
                type="button"
                role="radio"
                aria-checked={previaAncho === "movil"}
                className={
                  previaAncho === "movil"
                    ? "panel-config-segmento-activa"
                    : undefined
                }
                onClick={() => setPreviaAncho("movil")}
              >
                <Smartphone aria-hidden="true" />
                Móvil
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={previaAncho === "escritorio"}
                className={
                  previaAncho === "escritorio"
                    ? "panel-config-segmento-activa"
                    : undefined
                }
                onClick={() => setPreviaAncho("escritorio")}
              >
                <Monitor aria-hidden="true" />
                Escritorio
              </button>
            </div>
            <button
              className="panel-boton panel-boton-sm"
              type="button"
              onClick={() => setPreviaSello(Date.now())}
            >
              <RefreshCw aria-hidden="true" />
              Actualizar
            </button>
          </>
        ) : null}
      </div>
      {previaAbierta ? (
        <div
          className={`panel-previa-marco${previaAncho === "movil" ? " panel-previa-movil" : ""}`}
          id="vista-previa-radio"
        >
          <iframe
            key={previaSello}
            src="/?preview=1"
            title="Vista previa de la radio pública"
            loading="lazy"
          />
        </div>
      ) : null}
      {previaAbierta ? (
        <p className="panel-previa-aviso">
          La vista previa refleja lo guardado — los cambios sin guardar no se
          ven. No suma oyentes ni suena la señal.
        </p>
      ) : null}
    </section>
  );
}
