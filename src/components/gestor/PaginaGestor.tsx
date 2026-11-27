"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Album as AlbumIcon,
  Archive,
  CalendarClock,
  ChevronDown,
  Disc3,
  Eye,
  ExternalLink,
  FileText,
  Info,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Settings,
  ShieldCheck,
  Table2,
  Users,
} from "lucide-react";
import { PuertaEspera } from "@/components/fugatti/PuertaBiblioteca";
import { Resumen } from "@/components/gestor/Resumen";
import { PantallaCambioPin } from "@/components/gestor/PantallaCambioPin";
import { FESTIVAL_DEFECTO } from "@/lib/festival";
import { borrarToken } from "@/lib/llave-cliente";
import type { Permiso } from "@/lib/permisos";
import { iniciales, type Seccion, type Subconfig } from "@/components/gestor/tipos";
import {
  useSesionGestor,
  useDatosGestor,
  useCajonPanel,
  useLateralPanel,
} from "./usePanelGestor";
import { useNavegacionGestor } from "./useNavegacionGestor";

const Biblioteca = dynamic(() =>
  import("@/components/gestor/Biblioteca").then((m) => m.Biblioteca),
);
const Albumes = dynamic(() =>
  import("@/components/gestor/Albumes").then((m) => m.Albumes),
);
const Letras = dynamic(() =>
  import("@/components/gestor/Letras").then((m) => m.Letras),
);
const Cuentas = dynamic(() =>
  import("@/components/gestor/Cuentas").then((m) => m.Cuentas),
);
const Configuracion = dynamic(() =>
  import("@/components/gestor/Configuracion").then((m) => m.Configuracion),
);

const TITULOS: Record<Seccion, { titulo: string; descripcion: string }> = {
  resumen: {
    titulo: "Resumen",
    descripcion: "La radio de un vistazo: señal, métricas y actividad.",
  },
  biblioteca: {
    titulo: "Biblioteca",
    descripcion: "Las canciones de la casa: subir, editar y la rotación.",
  },
  albumes: {
    titulo: "Álbumes",
    descripcion:
      "Las carpetas que agrupan las canciones; su nombre suena en la radio.",
  },
  letras: {
    titulo: "Letras",
    descripcion: "Automáticas de LRCLIB o pegadas a mano, una por una.",
  },
  cuentas: {
    titulo: "Cuentas",
    descripcion: "Quién tiene llave del panel y con qué poderes.",
  },
  configuracion: {
    titulo: "Configuración",
    descripcion: "El acceso, la apariencia del panel y tus datos.",
  },
};

const ICONO_SUB: Record<
  Subconfig,
  React.ComponentType<{ className?: string }>
> = {
  acceso: ShieldCheck,
  apariencia: Palette,
  evento: CalendarClock,
  redes: ExternalLink,
  integraciones: Disc3,
  datos: Archive,
  bitacora: Table2,
  acerca: Info,
};

export function PaginaGestor({
  pantallaPinInicial = false,
  logoPanel,
}: {
  pantallaPinInicial?: boolean;

  logoPanel?: string;
}) {
  const { conectado, setConectado, quien, setQuien, verificarSesion, cerrarSesion } =
    useSesionGestor();

  const esDueno = quien?.rol === "dueno";
  const esEspectador = quien?.rol === "espectador";
  const misPermisos = new Set(
    (quien?.permisos ?? []).filter((p): p is Permiso => typeof p === "string"),
  );

  const sucioRef = useRef(false);
  const alCambiarSucio = useCallback((sucio: boolean) => {
    sucioRef.current = sucio;
  }, []);

  const { esMovil, cajonAbierto, setCajonAbierto, botonMenuRef, cajonRef, cerrarCajon } =
    useCajonPanel();
  const { lateralAbierto, alternarLateral, abrirLateral } = useLateralPanel();

  const nav = useNavegacionGestor({
    esDueno,
    esEspectador,
    misPermisos,
    sucioRef,
    esMovil,
    cerrarCajon,
  });

  const datos = useDatosGestor(conectado, quien, verificarSesion);

  useEffect(() => {
    if (!conectado) return;
    const latido = () => {
      if (document.visibilityState === "visible") void verificarSesion();
    };
    const t = setInterval(latido, 60_000);
    const alMirar = () => latido();
    document.addEventListener("visibilitychange", alMirar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alMirar);
    };
  }, [conectado, verificarSesion]);

  useEffect(() => {
    if (conectado) void verificarSesion();
  }, [nav.seccion, conectado, verificarSesion]);

  useEffect(() => {
    if (conectado === false) sucioRef.current = false;
  }, [conectado]);

  const [tikTak, setTikTak] = useState(0);
  useEffect(() => {
    if (!conectado || !esEspectador) return;
    const t = setInterval(() => setTikTak((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [conectado, esEspectador]);

  useEffect(() => {
    if (!conectado || !esEspectador || !quien?.expiraISO) return;
    if (Date.now() >= Date.parse(quien.expiraISO)) {
      borrarToken();
      void fetch("/api/biblioteca/sesion", {
        method: "DELETE",
        keepalive: true,
      }).catch(() => {});
      setConectado(false);
      setQuien(null);
    }
  }, [conectado, esEspectador, quien?.expiraISO, tikTak]);

  const salir = async () => {
    if (
      !sucioRef.current ||
      window.confirm(
        "Hay cambios sin guardar en esta sección. ¿Salir de todos modos?",
      )
    ) {
      sucioRef.current = false;
    } else {
      return;
    }

    try {
      sessionStorage.removeItem("fugatti-pantalla-pin");
    } catch {}
    await cerrarSesion();
    datos.vaciar();
  };

  const pantallaPin = nav.pantallaPinActiva(
    pantallaPinInicial || quien?.requiereCambioPin,
  );
  useEffect(() => {
    if (conectado === false && !pantallaPin) {
      try {
        sessionStorage.setItem("fugatti-sesion-caducada", "1");
      } catch {}
      window.location.replace("/acceso");
    }
  }, [conectado, pantallaPin]);

  if (pantallaPin) {
    return (
      <div className="panel">
        <PantallaCambioPin
          alCambiar={() => {
            nav.setPinYaCambiado(true);
            try {
              sessionStorage.removeItem("fugatti-pantalla-pin");
            } catch {}
            void verificarSesion();
          }}
          onSalir={() => void salir()}
        />
      </div>
    );
  }

  if (conectado === null) {
    return <PuertaEspera texto="Abriendo el panel…" />;
  }

  if (!conectado) {
    return <PuertaEspera texto="Abriendo la puerta…" />;
  }

  const itemsNav: {
    id: Seccion;
    etiqueta: string;
    icono: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "resumen",
      etiqueta: "Resumen",
      icono: <LayoutDashboard aria-hidden="true" />,
    },
    {
      id: "biblioteca",
      etiqueta: "Biblioteca",
      icono: <LibraryBig aria-hidden="true" />,
      badge: datos.canciones.length,
    },
    {
      id: "albumes",
      etiqueta: "Álbumes",
      icono: <AlbumIcon aria-hidden="true" />,
      badge: datos.albumes.length,
    },
    {
      id: "letras",
      etiqueta: "Letras",
      icono: <FileText aria-hidden="true" />,
      badge: datos.canciones.filter((c) => !c.conLetra).length || undefined,
    },
    ...(esDueno
      ? [
          {
            id: "cuentas" as Seccion,
            etiqueta: "Cuentas",
            icono: <Users aria-hidden="true" />,
            badge: datos.cuentas.length,
          },
        ]
      : []),
    ...(esEspectador
      ? []
      : [
          {
            id: "configuracion" as Seccion,
            etiqueta: "Configuración",
            icono: <Settings aria-hidden="true" />,
          },
        ]),
  ];

  const subActiva = nav.subSegura(nav.subConfig);
  const infoSub = nav.subconfigsVisibles.find((c) => c.id === subActiva);
  const info =
    nav.seccionVisible === "configuracion" && infoSub
      ? {
          titulo: `Configuración · ${infoSub.etiqueta}`,
          descripcion: infoSub.descripcion,
        }
      : TITULOS[nav.seccionVisible];

  const restante = (() => {
    if (!esEspectador || !quien?.expiraISO) return "";
    const ms = Date.parse(quien.expiraISO) - Date.now();
    if (ms <= 0) return "expirando…";
    const min = Math.ceil(ms / 60_000);
    if (min < 60) return `expira en ${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `expira en ${h} h ${m} min` : `expira en ${h} h`;
  })();

  const expandida = esMovil || lateralAbierto;

  return (
    <div className={`panel${lateralAbierto ? "" : " panel-lateral-cerrado"}`}>
      <div className="panel-menu-barra">
        <button
          ref={botonMenuRef}
          className="panel-boton-menu"
          type="button"
          onClick={() => setCajonAbierto((v) => !v)}
          aria-expanded={cajonAbierto}
          aria-controls="panel-lateral-cajon"
        >
          <Menu aria-hidden="true" />
          <span>Menú</span>
        </button>
        <p className="panel-menu-titulo">FUGATTI</p>
      </div>
      <div
        className={`panel-cajon-fondo${cajonAbierto ? " panel-cajon-fondo-visible" : ""}`}
        onClick={() => cerrarCajon()}
        aria-hidden="true"
        inert={!cajonAbierto}
      />
      <aside
        ref={cajonRef}
        className="panel-lateral"
        id="panel-lateral-cajon"
        aria-label={
          lateralAbierto ? "Barra lateral del panel" : "Barra lateral contraída"
        }
        data-cajon-abierto={esMovil ? cajonAbierto : undefined}
        tabIndex={-1}
        inert={esMovil && !cajonAbierto}
      >
        <div className="panel-lateral-marca">
          {logoPanel ? (
            <img src={logoPanel} alt="" width={40} height={40} />
          ) : (
            <span className="panel-lateral-marca-hueco" aria-hidden="true">
              {FESTIVAL_DEFECTO.nombre.charAt(0) || "R"}
            </span>
          )}
          {expandida ? (
            <div>
              <p className="panel-lateral-nombre">FUGATTI</p>
              <p className="panel-lateral-sub">Panel de control</p>
            </div>
          ) : null}
          <button
            className="panel-lateral-alternar"
            type="button"
            onClick={alternarLateral}
            aria-label={
              lateralAbierto
                ? "Contraer la barra lateral"
                : "Expandir la barra lateral"
            }
            title={lateralAbierto ? "Contraer" : "Expandir"}
          >
            {lateralAbierto ? (
              <PanelLeftClose aria-hidden="true" />
            ) : (
              <PanelLeftOpen aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="panel-lateral-nav" aria-label="Secciones del panel">
          {itemsNav.map((item) => {
            const esConfig = item.id === "configuracion";

            const subAbierto =
              esConfig &&
              nav.seccionVisible === "configuracion" &&
              (expandida || nav.subMenuAbierto);
            return (
              <div key={item.id} className="panel-lateral-nav-grupo">
                <button
                  type="button"
                  className={`panel-lateral-boton${nav.seccionVisible === item.id ? " panel-lateral-boton-activo" : ""}`}
                  onClick={() => {
                    if (item.id === "biblioteca") {
                      nav.setAlbumFiltro("todos");
                      nav.setArtistaFiltro(null);
                    }
                    if (esConfig) {
                      if (!lateralAbierto && !esMovil) {
                        abrirLateral();
                      }
                      if (nav.seccion !== "configuracion") {
                        nav.irA("configuracion");

                        nav.setSubMenuAbierto(true);
                      } else {
                        nav.setSubMenuAbierto((v) => !v);
                      }
                    } else {
                      nav.irA(item.id);
                    }
                  }}
                  aria-current={nav.seccionVisible === item.id ? "page" : undefined}
                  aria-expanded={
                    esConfig
                      ? nav.seccionVisible === "configuracion" || nav.subMenuAbierto
                      : undefined
                  }
                  aria-controls={esConfig ? "submenu-configuracion" : undefined}
                  title={expandida ? undefined : item.etiqueta}
                >
                  {item.icono}
                  {expandida ? <span>{item.etiqueta}</span> : null}
                  {expandida && esConfig ? (
                    <ChevronDown
                      aria-hidden="true"
                      className={`panel-submenu-chevron${subAbierto ? " panel-submenu-chevron-arriba" : ""}`}
                    />
                  ) : null}
                  {item.badge !== undefined && expandida ? (
                    <span className="panel-lateral-badge">{item.badge}</span>
                  ) : null}
                </button>
                {esConfig && nav.seccionVisible === "configuracion" ? (
                  <div
                    className="panel-submenu"
                    id="submenu-configuracion"
                    data-abierto={
                      nav.seccionVisible === "configuracion" &&
                      (expandida || nav.subMenuAbierto)
                    }
                  >
                    {nav.subconfigsVisibles.map((c) => {
                      const IconoSub = ICONO_SUB[c.id];
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`panel-submenu-boton${
                            nav.seccionVisible === "configuracion" &&
                            subActiva === c.id
                              ? " panel-submenu-boton-activo"
                              : ""
                          }`}
                          onClick={() => {
                            if (nav.seccion !== "configuracion")
                              nav.irA("configuracion");
                            nav.irASubconfig(c.id);
                          }}
                          aria-current={
                            nav.seccionVisible === "configuracion" &&
                            subActiva === c.id
                              ? "page"
                              : undefined
                          }
                        >
                          <IconoSub aria-hidden="true" />
                          <span>{c.etiqueta}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="panel-lateral-pie">
          <Link className="panel-lateral-enlace" href="/">
            <Radio aria-hidden="true" />
            {expandida ? <span>Ver la radio</span> : null}
          </Link>
          <div className="panel-sesion">
            {quien?.foto ? (
              <img src={quien.foto} alt="" width={32} height={32} />
            ) : (
              <span className="panel-sesion-iniciales" aria-hidden="true">
                {iniciales(quien?.nombre ?? "?")}
              </span>
            )}
            {expandida ? (
              <div className="panel-sesion-texto">
                <p className="panel-sesion-nombre">
                  {quien?.nombre ?? "Cuenta"}
                </p>
                <p className="panel-sesion-rol">
                  {quien?.tipo === "espectador"
                    ? "Acceso temporal"
                    : quien?.tipo === "pin"
                      ? "PIN del dueño"
                      : quien?.rol === "dueno"
                        ? "Dueño"
                        : "Colaborador"}
                </p>
              </div>
            ) : null}
            <button
              className="panel-icono"
              type="button"
              onClick={() => void salir()}
              aria-label="Salir del panel"
              title="Salir del panel"
            >
              <LogOut aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <div className="panel-principal">
        <header className="panel-cabecera">
          <div>
            <h1 className="panel-cabecera-titulo">{info.titulo}</h1>
            <p className="panel-cabecera-descripcion">{info.descripcion}</p>
          </div>
          {datos.meta ? (
            <p className="panel-cabecera-estado">
              {datos.meta.activas}/{datos.meta.total} en el aire
            </p>
          ) : null}
        </header>

        {esEspectador ? (
          <div className="panel-espectador" role="status">
            <Eye aria-hidden="true" />
            <p>
              <strong>Acceso temporal · solo lectura.</strong> Estás viendo el
              panel como invitado{restante ? ` (${restante})` : ""}: para hacer
              cambios hace falta una cuenta.
            </p>
          </div>
        ) : null}

        <main className="panel-cuerpo">
          {nav.seccionVisible === "resumen" ? (
            <Resumen
              canciones={datos.canciones}
              albumes={datos.albumes}
              artistas={datos.artistas}
              meta={datos.meta}
              cuentas={datos.cuentas}
              alAire={datos.alAire}
              oyentes={datos.oyentes}
              historial={datos.historial}
              senal={datos.senalEstado}
              esDueno={esDueno}
              soloLectura={esEspectador}
              onIrA={nav.irA}
              onRefrescarAire={() => void datos.cargarAire()}
              onDesconexion={() => setConectado(false)}
            />
          ) : null}

          {nav.seccionVisible === "biblioteca" ? (
            <Biblioteca
              canciones={datos.canciones}
              albumes={datos.albumes}
              albumFiltro={nav.albumFiltro}
              setAlbumFiltro={nav.setAlbumFiltro}
              artistaFiltro={nav.artistaFiltro}
              setArtistaFiltro={nav.setArtistaFiltro}
              soloLectura={esEspectador}
              onRefrescar={() => void datos.cargarBibliotecaYAlbumes()}
              onDesconexion={() => setConectado(false)}
              logoPanel={logoPanel}
            />
          ) : null}

          {nav.seccionVisible === "albumes" ? (
            <Albumes
              albumes={datos.albumes}
              artistas={datos.artistas}
              canciones={datos.canciones}
              sueltas={datos.sueltas}
              soloLectura={esEspectador}
              onRefrescar={() => void datos.cargarBibliotecaYAlbumes()}
              onVerCanciones={(albumId) => {
                nav.setArtistaFiltro(null);
                nav.irA("biblioteca", albumId);
              }}
              onVerArtista={nav.irAArtista}
              onDesconexion={() => setConectado(false)}
            />
          ) : null}

          {nav.seccionVisible === "letras" ? (
            <Letras
              canciones={datos.canciones}
              albumes={datos.albumes}
              soloLectura={esEspectador}
              onRefrescar={() => void datos.cargarBibliotecaYAlbumes()}
              onDesconexion={() => setConectado(false)}
            />
          ) : null}

          {nav.seccionVisible === "cuentas" && esDueno ? (
            <Cuentas
              cuentas={datos.cuentas}
              onRefrescar={() => void datos.cargarCuentas()}
              onDesconexion={() => setConectado(false)}
            />
          ) : null}

          {nav.seccionVisible === "configuracion" && !esEspectador ? (
            <Configuracion
              quien={quien}
              meta={datos.meta}
              totalCanciones={datos.canciones.length}
              duracionTotalSeg={datos.canciones.reduce(
                (s, c) => s + c.duracionSeg,
                0,
              )}
              onSalir={() => void salir()}
              sub={subActiva}
              onSucio={alCambiarSucio}
              logoPanel={logoPanel}
              descarte={nav.descarte}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
