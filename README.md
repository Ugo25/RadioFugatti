<h1 align="center">Radio Fugatti</h1>

<p align="center">
  <img src="./public/fugatti-logo.png" alt="Fugatti Propaganda" width="200">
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

### Qué cambió en 2.1.21

- **La subida del panel ahora convierte todo a MP3.** Igual que hace
  Radio Chiripa al recibir una canción, se lee el archivo subido (sus
  etiquetas, su portada y su duración) y se convierte con ffmpeg — que viaja
  dentro del paquete (`ffmpeg-static`), no hay que instalar nada en el
  servidor — a MP3 constante de 160 kbps, 44,1 kHz y estéreo, sin portada
  incrustada. Acepta MP3, M4A, FLAC, OGG y WAV; si la conversión falla, la
  canción se guarda tal como llegó.
- **Un formato único para toda la biblioteca** pesa menos (una canción de
  5,2 MB quedó en 4,3 MB), arranca igual en todos los navegadores y, al no
  llevar la portada incrustada, el reproductor tiene los metadatos con el
  primer bloque que descarga.
- **Al volver a la página después de dejarla en segundo plano**, el
  reproductor descarta el estado de fin que pudo quedar obsoleto y vuelve a
  sincronizar la pista actual antes de reanudar, en vez de saltar
  prematuramente a la siguiente.
- **`scripts/convertir-biblioteca.mjs`** convierte las canciones que ya
  estaban guardadas al mismo formato: aparta los originales en
  `media/biblioteca-originales/`, es repetible y se puede probar antes con
  `--probar`. (El nombre del festival también se muestra sin el prefijo
  «Radio» de la marca.)

### Qué cambió en 2.1.20

- **El cambio de canción ya no se queda en loop en el móvil.** La duración
  que anuncia el servidor (medida del archivo) puede ser unos segundos mayor
  que lo que el audio realmente dura al reproducirlo; el reproductor llegaba
  al final antes del relevo, agotaba una espera fija y volvía a
  «sintonizar» la canción terminada: repetía su último segundo, volvía a
  terminar, re-descargaba… y el botón quedaba girando. Ahora la espera se
  estira hasta lo que falta de la canción según el servidor (con un máximo),
  y la canción nueva arranca en el minuto en vivo.
- **Se acabaron las descargas dobles.** Al llegar el relevo, la reserva de
  la canción que iba a sonar se revocaba para bajar la siguiente y el audio
  terminaba pidiéndola por red de nuevo. Ahora suena primero y después se
  reserva la próxima; una reserva en curso ya no se reinicia por cada
  sondeo. La primera carga deja de competir consigo misma.

### Qué cambió en 2.1.19

- **El cambio de canción es casi al instante.** El reloj del teléfono y el
  del servidor no coinciden exactamente, así que el audio podía llegar a su
  fin antes de que el servidor hiciera el relevo: el reproductor volvía a
  «sintonizar» la canción que ya terminó (repetía su último segundo, volvía
  a terminar, volvía a intentar) y ahí se iban los segundos de silencio.
  Ahora, al terminar una canción, se espera el relevo pidiendo la señal cada
  medio segundo, sin re-sintonizar lo que ya sonó.
- **La canción siguiente arranca de la reserva en memoria.** Si la reserva
  se había cortado a medias, se reintenta; y si todavía está bajando cuando
  llega el relevo, se espera un momento a que termine en vez de volver a
  pedirla desde cero por la red.
- **La señal no se sirve de la caché del navegador**, para que el relevo se
  vea en cuanto ocurre.

### Qué cambió en 2.1.18

- **Al cambiar de canción, la radio ya no se detiene.** El reproductor venía
  usando un segundo audio de reserva para la canción siguiente y, al llegar
  el cambio, cambiaba de elemento: en el móvil el navegador solo deja sonar
  al audio que el propio oyente desbloqueó con su toque, así que a veces la
  música moría ahí hasta el siguiente play. Ahora hay un único audio para
  toda la sesión y la reserva queda en memoria, lista para ese mismo
  elemento.
- **El toque desbloquea el audio en el acto.** Antes de pedir la señal, el
  botón habilita el audio dentro del gesto (con un silencio corto), que es
  como iOS exige que se haga; el play de más tarde ya no llega «fuera de
  turno».
- **Limpieza de temporizadores** al terminar una descarga completa, aunque
  se haya cancelado a mitad.

### Qué cambió en 2.1.17

- **En el móvil, el primer toque ya no se pierde.** La página tarda varios
  segundos en estar lista en un teléfono, y un toque dado antes de ese momento
  no llegaba al botón: la radio parecía no contestar hasta que recargabas. Un
  guionito que nace con la página anota esos toques y el reproductor arranca
  solo en cuanto puede.
- **La canción siguiente ya no se descarga antes de tiempo.** Antes, al abrir
  la página, la radio ya estaba bajando la próxima canción aunque nadie hubiera
  dado play: en un móvil eso se comía la conexión justo cuando pedías la
  actual. Ahora la reserva empieza cuando la radio ya está sonando.

### Qué cambió en 2.1.16

- **El botón de play ya no se queda girando sin fin.** En 2.1.15 algunas
  esperas no tenían límite: si la conexión del teléfono se colgaba al pedir
  la señal o un trozo de la canción, el reproductor esperaba para siempre y
  los toques no hacían nada. Ahora cada espera tiene tope: la señal se pide
  dos veces (8 s cada una), el audio se da por colgado si dejan de llegar
  datos durante 8 s y situarse en el minuto en vivo tarda como mucho 25 s.
- **Si una petición se cuelga, la radio lo arregla sola.** Vuelve a pedir la
  canción entera por otra conexión (se ve «Descargando la canción… N %») y
  suena desde memoria.
- **Si no hay manera, lo dice.** Aparece «La conexión está tardando. Toca ▶
  para volver a intentarlo.» o, si no hay red, «No se pudo conectar con la
  señal: revisa tu conexión.» (2.1.15 decía en ese caso que la señal no
  estaba al aire). Tocar ▶ arranca un intento nuevo.
- **El botón responde mientras carga.** Un toque corta la espera en cualquier
  momento, también mientras pide la señal.

Qué significa cada aviso está en INSTALACION.md, sección «Si el botón de
play se queda girando».

### Qué cambió en 2.1.15

- **La canción ya no arranca desde el principio.** El reproductor sitúa
  el audio en el minuto en vivo sin dejar oír otro trozo por el camino
  (en silencio y con el aviso «Sintonizando el punto en vivo…»), salta
  solo cuando el navegador ya puede hacerlo, comprueba que el salto
  surtió efecto y, si traerse ese trozo por una conexión lenta lo dejó
  atrás, lo afina. Si el servidor de donde sale el audio no admite saltos
  (un proxy o CDN intermedio que ignora los rangos), descarga la canción
  y la reproduce desde memoria.
- **Arranca antes en conexiones lentas.** La radio pide el audio sin la
  etiqueta ID3 inicial (donde va la portada incrustada): el navegador
  tiene los metadatos con el primer bloque de datos en vez de después de
  descargar más de 1 MB.
- **El punto en vivo ya no depende del reloj del oyente.** La señal
  viaja con la hora del servidor y cada dispositivo la convierte a la
  suya.

Cómo comprobar que el servidor admite rangos está en la sección técnica
de INSTALACION.md.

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
