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
la misma carpeta), **no borres ni sobrescribas** `media/` ni
`respaldos/`: ahí está todo lo tuyo.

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
