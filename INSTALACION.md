# INSTALACIÓN — Radio Fugatti

Bienvenido. Este paquete es tu radio completa: la web pública, la
biblioteca de canciones con letras y portadas, el panel privado para
administrarla y las copias de seguridad. Está pensado para instalarse
en cualquier equipo o servicio donde pueda correr Node.js — tu
computadora, un VPS alquilado o un hosting con Node.

Sigue los pasos en orden y en diez minutos está al aire.

---

## 1. Qué necesitas

- **Node.js**, versión **22 o 24** (la radio lo declara en su
  `package.json`; Node 20 quedó sin soporte). Descárgalo de
  <https://nodejs.org> si no lo tienes.
- Un equipo o servicio donde puedas abrir una terminal y ejecutar
  comandos (tu PC, un VPS, un hosting con Node).
- Unos 200 MB libres de disco (más lo que ocupen tus canciones).

Para comprobar tu versión de Node (si ya lo tienes):

```bash
node --version
```

## 2. Instalar en 3 pasos

1. **Descomprime** el zip en una carpeta; entra en ella:

   ```bash
   cd fugatti-radio
   ```

2. **Instala** las piezas y **construye** la radio (tarda unos
   minutos; solo se hace la primera vez):

   ```bash
   npm ci
   npm run build
   ```

3. **Arráncala**:

   ```bash
   npm start
   ```

Abre <http://localhost:3000> en tu navegador: la radio está sonando.
Para detenerla, pulsa `Ctrl + C` en la terminal. Para volver a
arrancarla otro día, solo `npm start` (instalar y construir ya quedó
hecho).

## 3. Primer acceso al panel

El panel privado es donde administras la radio (canciones, textos,
imágenes, cuentas). Se abre en:

<http://localhost:3000/acceso>

El **PIN inicial viene puesto de fábrica** en el archivo `.env.local`
que acompaña al paquete — no tienes que editarlo ni cambiar nada.
Ábrelo con cualquier editor de texto, busca la línea:

```
GESTOR_PIN=…aquí-va-el-pin…
```

y úsalo para entrar. El panel te **obligará a cambiarlo** enseguida;
después de eso el PIN inicial deja de valer. Si en tu copia no
hubiera PIN en el archivo, el PIN de arranque se muestra una sola vez
en la terminal donde arrancaste la radio — guárdalo de ahí.

## 4. Lo que se configura desde el panel

Todo entra por **Configuración**, en el menú de la izquierda del
panel. Dentro verás estas secciones (los nombres son los que ves en
pantalla):

- **Configuración → Apariencia**: el logo, el logotipo horizontal (el
  texto grande) y el cartel, más el color de acento. Ahí mismo está
  el tema del panel (claro u oscuro).
- **Configuración → Sitio y evento**: fechas, sede, ciudad, enlace de
  boletos, textos del evento y la **zona horaria** (viene de fábrica
  en `America/Mazatlan`; cámbiala si tu radio vive en otra hora).
- **Configuración → Redes**: los enlaces de redes y la vista previa.
- **Configuración → Cuentas**: crear cuentas con correo o usuario y contraseña
  para tu equipo (invitados de solo lectura, editores, dueño).
- **Configuración → Datos y copias**: copias de seguridad manuales y
  automáticas, y restaurar una copia cuando haga falta.

Las canciones, álbumes y letras se administran en **Biblioteca**,
**Álbumes** y **Letras** (menús propios del panel, no de
Configuración).

## 5. Dónde quedan tus datos

- **`media/`** (se crea sola junto al proyecto la primera vez que
  arrancas): la base de datos, canciones subidas, portadas y letras.
- **`respaldos/`** (también se crea sola): los ZIP de las copias de
  seguridad que generes o programes desde el panel.

Si algún día actualizas el código (descomprimes una versión nueva en
la misma carpeta), **no borres ni sobrescribas** `media/`,
`respaldos/` ni tu `.env.local` (ahí están tu PIN del panel y, si la
publicaste, las variables de tu proxy): ahí está todo lo tuyo. El
`.env.local` que trae el paquete es para una instalación desde cero.

Una copia que vive en el mismo disco que la radio no te salva si el
equipo se pierde o le roban: **descarga los ZIP de `respaldos/` y
guárdalos en otro lugar** (otro disco, una nube). Programar copias
automáticas está en Configuración → Datos y copias.

## 6. Soporte

Para cualquier duda o avería con esta instalación, escribe a:

**【CONTACTO_SOPORTE — completa esta línea con tu nombre, teléfono o
correo de soporte】**

---

## 7. Sección técnica (solo si administras el servidor)

Lo que sigue **no lo necesitas** para usar la radio en local. Es para
quien la publique en internet detrás de un proxy inverso. Si ese no es
tu caso, puedes ignorar esta sección por completo.

Variables opcionales para el archivo `.env.local` (la radio arranca
bien sin ninguna de ellas):

- **`TRUSTED_PROXY`** — ponla solo si la radio está detrás de un
  proxy inverso o túnel: `TRUSTED_PROXY=1` para un proxy normal
  (Nginx, un panel de hosting) o `TRUSTED_PROXY=cloudflare` para un
  túnel de Cloudflare — y en ese caso haz que la radio escuche solo
  en local, con `HOSTNAME=127.0.0.1` en el entorno. **Por qué**: sin
  esta variable, todas las visitas llegan con la misma IP (la del
  proxy) y los límites de peticiones se comparten entre todos tus
  visitantes; con un valor que no corresponda a tu proxy, alguien
  podría falsificar su IP. Si la radio está expuesta directamente a
  internet, no pongas nada.
- **`BLOQUEAR_HOTLINK=1`** con **`ORIGENES_PROPIOS=https://tu-dominio,
https://www.tu-dominio`** — impide que otros sitios enlacen tu
  audio y tus portadas para servírselos a su público.
- **`RESPALDOS_DIR=/una/ruta/absoluta`** — mueve las copias a otra
  carpeta del servidor (por defecto, `respaldos/` junto al proyecto).
- **`BLOQUEAR_IFRAMES=1`** — nadie puede incrustar tu radio dentro
  de un marco de otra web.

El arranque bajo un gestor de procesos (ejemplo con pm2, dominio de
marcador `tu-dominio.com`):

```bash
pm2 start npm --name fugatti --cwd /ruta/a/fugatti-radio -- start
```

### Si las canciones arrancan siempre desde el principio

La radio salta al minuto en vivo de cada canción, y para eso el navegador
pide al servidor **trozos del archivo** (una petición con cabecera
`Range` y una respuesta `206 Partial Content`). La radio los admite por
sí misma; lo que puede romperlos es un proxy inverso, un CDN o el panel
del hosting que se interpone. Cuando pasa, el navegador recibe la
canción como un chorro que solo corre hacia adelante, no puede saltar, y
**cualquier canción arranca desde el segundo 0**, en web y en móvil.

Para comprobarlo con la radio ya publicada, abre
`https://tu-dominio.com/api/radio/now-playing` en el navegador, copia el
valor de `audioUrl` y pide sus primeros 100 bytes (sustituye tu dominio):

```bash
curl -s -o /dev/null -w '%{http_code}\n' -r 0-99 "https://tu-dominio.com/api/biblioteca/audio/NOMBRE-DE-ARCHIVO.mp3"
```

Responde `206` si todo va bien y `200` si ese intermediario está
ignorando los rangos. En ese caso, quien administra el servidor tiene que
asegurar de que las peticiones a `/api/biblioteca/audio/` conserven su
cabecera `Range` al pasar por el proxy o el CDN.

Desde la versión 2.1.15 la radio se defiende sola de todos modos: si
nota que no puede saltar, descarga la canción entera y la reproduce desde
la memoria del dispositivo. Cuesta unos segundos más al arrancar cada
canción y más datos móviles, así que conviene arreglar la causa.

### Si el botón de play se queda girando

Hasta la versión 2.1.15, si la conexión se quedaba colgada justo al pulsar
play, el reproductor esperaba sin límite y los toques no hacían nada: solo
se salía recargando la página. Desde la 2.1.16 ninguna espera es infinita.
Lo que puede leerse bajo el botón:

- **«Sintonizando el punto en vivo…»**: normal mientras arranca. Con una
  conexión sana dura de uno a unos pocos segundos.
- **«Descargando la canción… N %»**: una petición del audio se colgó (o el
  servidor no admite rangos). La radio se trae la canción entera por otra
  conexión y sigue sola.
- **«La conexión está tardando. Toca ▶ para volver a intentarlo.»**: la red
  no contestó. Toca ▶: el intento nuevo sale por otra conexión.
- **«No se pudo conectar con la señal: revisa tu conexión.»** o **«El
  reproductor no pudo cargar. Revisa tu conexión o intenta de nuevo.»**: no
  hay red o el servidor no responde.
- Mientras carga, tocar el botón **corta la espera** (el botón se anuncia
  como «Detener la carga»).

Si «Descargando la canción…» sale en todas las canciones, revisa la sección
anterior: el servidor no está admitiendo rangos.

### Si en el móvil la radio tarda en contestar al play

En un teléfono la página tarda varios segundos en estar lista (en una
computadora es casi al instante). Hasta la 2.1.16, un toque dado antes de
ese momento se perdía: parecía que la radio no contestaba hasta recargar.
Desde la 2.1.17 ese primer toque queda anotado y la radio arranca sola en
cuanto la página está lista. Si aun así no arranca, espera a que el botón
deje de girar y vuelve a tocar: cada toque es un intento nuevo.

También desde 2.1.17, la canción siguiente no se descarga hasta que la
radio ha sonado al menos una vez, para no partirse la conexión con el
audio que acabas de pedir.

### Si la música se detenía al cambiar de canción

Hasta la 2.1.18, al terminar una canción el reproductor cambiaba a un
segundo audio que había estado reservando en segundo plano. En el móvil,
el navegador solo deja sonar al audio que el propio oyente desbloqueó con
su toque, así que ese relevo a veces dejaba la radio muda hasta el
siguiente play (por eso no pasaba siempre: dependía de si el relevo
alcanzaba a prepararse). Desde la 2.1.18 hay un único audio para toda la
sesión y la canción siguiente se reserva en memoria para ese mismo
elemento. Además, el primer toque desbloquea el audio en el acto (así lo
exige iOS), antes de pedir la señal.

### Si al cambiar de canción la siguiente tardaba en arrancar

Hasta la 2.1.19, al terminar una canción el reproductor volvía a pedir la
señal y, si el servidor todavía tenía al aire la canción que ya terminó
(los relojes del teléfono y del servidor no coinciden al segundo), la
volvía a «sintonizar»: repetía su último segundo, volvía a terminar y
volvía a intentar, hasta que el servidor cambiaba. Eso era el silencio de
unos segundos entre canción y canción. Ahora se espera el relevo pidiendo
la señal cada medio segundo, y la canción nueva arranca desde la copia que
se reservó en memoria mientras sonaba la anterior. En un móvil con mala
señal puede notarse medio segundo o algo más, pero ya no hay espera a ciegas
ni re-sintonizaciones de una canción terminada.

### Si el cambio de canción se quedaba en loop (móvil) o la primera carga tardaba (web)

Hasta la 2.1.20 había dos restos. Uno: la duración que anuncia el servidor
viene de medir el archivo, y puede ser unos segundos mayor que lo que el
audio dura de verdad al reproducirlo (el reproductor llega al final antes
del relevo); la espera del relevo era fija y, al agotarse, volvía a
sintonizar la canción terminada — en el móvil eso quedaba en loop con el
botón girando. Ahora la espera se estira hasta lo que falta de la canción
según el servidor, con un máximo de 90 s. Dos: al llegar el relevo, la
reserva de la canción que iba a sonar se descartaba para bajar la
siguiente, y el audio la volvía a pedir por red (descarga doble: la primera
carga en web tardaba más de la cuenta). Ahora suena primero y después se
reserva la próxima.

### Si la biblioteca mezclaba formatos y pesos

Desde la 2.1.21, toda canción que se sube por el panel se convierte con
ffmpeg (incluido en el paquete, no hay que instalar nada) a MP3 constante
de 160 kbps, 44,1 kHz, estéreo y sin portada incrustada — el mismo trato
que Radio Chiripa da a sus subidas. Acepta MP3, M4A, FLAC, OGG y WAV de
hasta 60 MB; si la conversión falla, la canción se guarda tal como llegó.
Las canciones que ya estaban guardadas no cambian solas: para pasarlas al
mismo formato, con la radio detenida, corre

```bash
node scripts/convertir-biblioteca.mjs --probar   # solo muestra qué haría
node scripts/convertir-biblioteca.mjs            # convierte
```

Los originales quedan apartados en `media/biblioteca-originales/`
(bórralos cuando compruebes que todo suena bien) y el comando es
repetible: si se corta, al volver a correrlo sigue donde iba.

## 8. Tipografía de marca

Los títulos de marca (la radio, el panel de acceso, la tarjeta y la
historia de Instagram) usan **Sanguine Frost**, de Masyafi Studio. El
archivo `.ttf` ya viaja en el paquete (`src/app/fonts/sanguine-frost.ttf`,
con su nota de licencia al lado) y se registra solo: no hay que activar
ni descomentar nada — `npm run build` y `npm start` la cargan.

Sobre la licencia (leer `src/app/fonts/sanguine-frost-LICENCIA.txt`):
la descarga de dafont.com cubre **uso personal**. Para uso comercial
(p. ej. si la radio publicita o vende), compra la licencia del autor en
masyafistudio.com y borra el `.ttf` del paquete: todo cae solo a la
tipografía redondeada del sistema, sin romper nada — el `@font-face`
deja de resolver y los títulos se recolocan en la pila de respaldo.

Para cambiar la fuente de marca por otra con mejor licencia: pon el
`.ttf` nuevo en `src/app/fonts/`, cambia la ruta del `@font-face` en
`src/app/estilos/base.css` y `puerta.css`, y el nombre de la familia
en `src/lib/fuentes.ts` (`FAMILIA_SANGUINE`, sin comillas: el canvas
lo necesita limpio). Reconstruye y listo.
