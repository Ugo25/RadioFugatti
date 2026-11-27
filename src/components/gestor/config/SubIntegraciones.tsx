"use client";



import { Check, Disc3, ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import type { SpotifyPanel } from "./comun";



const enmascararId = (id?: string) =>
  id ? `${id.slice(0, 4)}••••${id.slice(-4)}` : "—";

export function SubIntegraciones({
  spotify,
  clientId,
  setClientId,
  secreto,
  setSecreto,
  probando,
  guardandoSpotify,
  avisoSpotify,
  probarSpotify,
  guardarCredencialesSpotify,
  borrarCredencialesSpotify,
}: {
  spotify: SpotifyPanel | null;
  clientId: string;
  setClientId: (v: string) => void;
  secreto: string;
  setSecreto: (v: string) => void;
  probando: boolean;
  guardandoSpotify: boolean;
  avisoSpotify: { tipo: "ok" | "error" | "info"; texto: string } | null;
  probarSpotify: () => Promise<unknown>;
  guardarCredencialesSpotify: () => Promise<unknown>;
  borrarCredencialesSpotify: () => Promise<unknown>;
}) {
  return (
      <section className="panel-tarjeta" aria-label="Integraciones">
        <h2 className="panel-tarjeta-titulo">
          <Disc3 aria-hidden="true" />
          Integraciones
        </h2>

        <p className="panel-config-subtitulo">
          <Disc3 aria-hidden="true" />
          Spotify · portadas de la biblioteca
        </p>
        <p className="panel-config-nota">
          Con tus credenciales de Spotify la radio busca la portada de cada
          canción que subes (cuando el MP3 no trae su propia carátula). El
          Client Secret queda guardado <strong>cifrado en el servidor</strong> y
          <strong>nunca</strong> sale de él: no viaja en las copias ni vuelve
          completo al panel. Sin credenciales, la radio sigue
          perfecta: portada del MP3, manual o por defecto.
        </p>

        {spotify?.configurado ? (
          <div className="panel-config-importar">
            <p className="panel-config-nota">
              Guardadas el{" "}
              {spotify.creadoISO
                ? new Date(spotify.creadoISO).toLocaleString("es-MX")
                : "—"}
              {spotify.creadoPor ? ` por ${spotify.creadoPor}` : ""}
              {spotify.legible === false
                ? " · el secreto no se puede leer en este servidor (vino de una copia de otra instalación): captúralo de nuevo"
                : ""}
            </p>
            <ul className="panel-config-enlaces">
              <li>
                <span>Client ID</span>
                <code>{enmascararId(spotify.clientId)}</code>
              </li>
              <li>
                <span>Client Secret</span>
                <code>{spotify.secretoEnmascarado ?? "••••"}</code>
              </li>
            </ul>
            {spotify.usandoEntorno ? (
              <p className="panel-config-nota">
                Ahora mismo la radio usa unas credenciales guardadas en el
                servidor, fuera del panel: al guardar aquí, estas pasan al
                frente.
              </p>
            ) : null}
          </div>
        ) : spotify?.usandoEntorno ? (
          <p className="panel-config-nota">
            La radio está usando unas credenciales guardadas en el servidor,
            fuera del panel. Si capturas las tuyas aquí, estas toman
            prioridad.
          </p>
        ) : (
          <p className="panel-config-nota">
            Todavía no hay credenciales capturadas aquí.
          </p>
        )}

        <div className="panel-edicion">
          <div className="panel-campo">
            <label htmlFor="spotify-client">Client ID</label>
            <input
              id="spotify-client"
              type="text"
              value={clientId}
              autoComplete="off"
              spellCheck={false}
              placeholder="El Client ID de tu app de Spotify"
              onChange={(e) => setClientId(e.target.value)}
            />
          </div>
          <div className="panel-campo">
            <label htmlFor="spotify-secret">
              Client Secret{" "}
              {spotify?.configurado ? "(déjalo vacío para conservar el actual)" : ""}
            </label>
            <input
              id="spotify-secret"
              type="password"
              value={secreto}
              autoComplete="new-password"
              placeholder={
                spotify?.configurado ? "•••• (sin cambios)" : "El Client Secret de tu app"
              }
              onChange={(e) => setSecreto(e.target.value)}
            />
          </div>
        </div>

        <div className="panel-config-pin-acciones">
          <button
            className="panel-boton"
            type="button"
            disabled={probando || (!clientId.trim() && !spotify?.configurado)}
            onClick={() => void probarSpotify()}
          >
            <RefreshCw aria-hidden="true" />
            {probando ? "Probando…" : "Probar conexión"}
          </button>
          <button
            className="panel-boton panel-boton-primario"
            type="button"
            disabled={
              guardandoSpotify ||
              !clientId.trim() ||
              (!secreto.trim() && !spotify?.configurado)
            }
            onClick={() => void guardarCredencialesSpotify()}
          >
            <Check aria-hidden="true" />
            {guardandoSpotify ? "Guardando…" : "Guardar"}
          </button>
          {spotify?.configurado ? (
            <button
              className="panel-boton panel-boton-peligro"
              type="button"
              disabled={guardandoSpotify}
              onClick={() => void borrarCredencialesSpotify()}
            >
              <Trash2 aria-hidden="true" />
              Borrar credenciales
            </button>
          ) : null}
        </div>

        {avisoSpotify ? (
          <p
            className={`panel-config-aviso${avisoSpotify.tipo === "error" ? " panel-config-aviso-error" : ""}`}
          >
            {avisoSpotify.texto}
          </p>
        ) : null}

        <details className="panel-config-guia">
          <summary>¿Cómo consigo mis credenciales de Spotify?</summary>
          <ol>
            <li>
              Entra al{" "}
              <a
                href="https://developer.spotify.com/dashboard"
                target="_blank"
                rel="noopener"
              >
                panel de desarrolladores de Spotify{" "}
                <ExternalLink aria-hidden="true" size={13} />
              </a>{" "}
              con tu cuenta (gratis).
            </li>
            <li>
              Botón <strong>Create app</strong>: ponle nombre (p. ej.
              «la radio») y descripción; en <em>Redirect URIs</em> no
              necesitas nada — escribe <code>http://localhost</code> si te lo
              pide.
            </li>
            <li>
              Marca <strong>Web API</strong> en «Which API/SDKs are you
              planning to use?» y acepta los términos.
            </li>
            <li>
              En la pantalla de tu app verás el <strong>Client ID</strong>
              (cópialo aquí) y, en <strong>Client secret</strong>, el botón
              «Reveal client secret» (cópialo aquí también).
            </li>
            <li>
              Guarda aquí abajo y dale a <strong>Probar conexión</strong>:
              debe decir que Spotify aceptó las credenciales.
            </li>
          </ol>
          <p className="panel-config-nota">
            Spotify permite ~20 pedidos de portada por minuto; la radio los
            hace solo al subir canciones nuevas, así que de sobra.
          </p>
        </details>
      </section>
  );
}
