<h1 align="center">Radio Fugatti</h1>

<p align="center">
  <img src="./public/fugatti-propaganda.png" alt="Fugatti Propaganda" width="200">
</p>

La web del **Festival Fugatti**: una radio en vivo que transmite la música de la casa, sincronizada contra el reloj del mundo, más el panel privado para administrarla.

Construido con **Next.js 16** y **React 19**. Sin base de datos externa: todo el estado (canciones, letras, cuentas, señal) vive en archivos dentro de `media/` — respaldar la radio es copiar una carpeta.

```
Radio pública (/)                Panel del gestor (/acceso → /gestor)
├─ Radio en vivo sincronizada    ├─ Biblioteca: subir y editar canciones
├─ Letra de la canción al aire   ├─ Álbumes y artistas
├─ Cartel, boletos y sobre       ├─ Letras (automáticas de LRCLIB o a mano)
├─ Historia y tarjeta p/ IG      ├─ Cuentas con roles (dueño/colaborador)
├─ Compartir en X e Instagram    ├─ Control al aire: pánico, nocturno,
├─ Datos del festival editables  │  audiencia de 24 h
│  (nombre, fechas, logo,        ├─ Enlaces del festival (redes)
│  cartel, boletos, colores…)    ├─ Integraciones: Spotify cifrado
└─ Modo sin evento automático    └─ Bitácora (quién cambió qué y cuándo)
```

## Requisitos

- **Node.js 24 LTS** (o 22, mientras dure su soporte; la 20 ya no recibe parches)
- npm (viene con Node)

## Puesta en marcha

La guía completa, paso a paso y sin conocimientos previos, está en
**INSTALACION.md**. En corto:

```bash
npm ci
npm run build
npm start
```

Con eso la radio queda al aire en `http://localhost:3000`. El panel tiene
puerta propia: **`/acceso`** es donde se identifica uno (cuenta, o el PIN
inicial que viene en `.env.local`) y **`/gestor`** es el panel de trabajo —
sin sesión, `/gestor` manda a la puerta; con sesión, `/acceso` lleva directo
al panel.

`.env.local` viene listo para usar en el paquete (solo trae el PIN
inicial); las variables opcionales — proxy, hotlink, respaldos — están
documentadas en la sección técnica de INSTALACION.md.

## Producción

```bash
npm run build   # compila y prepara .next/standalone (assets, public y media enlazados)
npm start       # arranca el servidor de producción (carga .env.local solo)
```

`npm start` funciona igual en Windows, macOS y Linux: los scripts
`arrancar.mjs` y `copiar-standalone.mjs` son Node puro, sin comandos de
shell.

## Estructura

- `src/` — la radio pública (`components/fugatti`) y el panel
  (`components/gestor`), APIs incluidas.
- `public/` — logo, cartel y estáticos del sitio.
- `scripts/` — arranque (`arrancar.mjs`, detrás de `npm start`) y copia del
  standalone (`copiar-standalone.mjs`, detrás de `npm run build`).
- `media/` y `respaldos/` se crean solos al arrancar (tus datos y tus
  copias: no los borres al actualizar).

Las pruebas automáticas (`node scripts/correr-pruebas.mjs`) cubren la
puerta, las subidas, la señal, las letras y las copias de datos; viven en el
repositorio de desarrollo y no viajan en el paquete de entrega.
