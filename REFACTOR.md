# REFACTOR — fugatti-radio 2.1.10/2.1.11

Refactor sin cambios de comportamiento sobre la base entregada. Cada fase es un commit
propio en el repo (`git log --oneline`): `8df4faa` fase 1, `451c491` fase 2, `6f25fa4`
fase 3, `195de1a` fase 4, `ba15884` fase 5. Línea base: `058aee9`.

## 1. Antes / después

| Métrica | Antes | Después |
| --- | --- | --- |
| Archivos de código (src+scripts) | 168 | 190 |
| Líneas totales | 40 753 | 40 653 |
| Configuracion.tsx | 1 221 líneas · 56 useState | 190 · 4 useState |
| PaginaGestor.tsx | 1 194 · 29 useState | 632 · 1 useState |
| Resumen.tsx | 837 · 10 useState | 350 · 0 (ControlAlAire y Sparkline a ResumenControlAire.tsx) |
| Biblioteca.tsx | 809 · 15 useState | sin cambios (ver decisión 3) |
| Albumes.tsx | 729 · 13 useState | sin cambios (ver decisión 3) |
| Cuentas.tsx | 629 · 10 useState | sin cambios (ver decisión 3) |
| control-aire.css | 1 954 líneas | 4 archivos (máx. 835) |
| base.css | 1 463 | 3 archivos (máx. 1 051) |
| radio.ts | 841 | 6 archivos (máx. 545) |
| respaldo.ts | 800 | 6 archivos (máx. 325) |
| respaldo-canciones.ts | 781 | sin cambios (revertido, ver decisión 5) |

Los 10 archivos más grandes pasan de tener 3 por encima de 1 100 líneas a solo 2 por
encima de 1 000 (CSS de la radio pública y puerta.css, no tocados por la tarea).

## 2. Archivos eliminados, creados y fusionados

**Eliminados**
- `scripts/orden-debug.mjs`, `orden-debug2.mjs`, `orden-debug3.mjs` — depuración puntual
  con rutas fijas a `/tmp`; grep confirmó que ni `package.json` ni `correr-pruebas.mjs`
  ni ningún otro script los usaba.
- `scripts/prueba-repro-arranque-directo.mjs` y `scripts/prueba-repro-respaldo.mjs` —
  huérfanas: nadie las ejecutaba (fuera del runner desde hace tiempo) y su cobertura
  vive hoy, más completa, en `prueba-arranque-directo.mjs` y `prueba-respaldo-automatico.mjs`.
- `src/lib/senal.ts` y `src/lib/fuentes.ts` — fusionados en `src/lib/constantes.ts`
  (eran de 1 constante cada uno).

**Creados**
- `src/lib/constantes.ts` (fusión anterior).
- `.env.example` — todas las variables que el código lee, documentadas y comentadas,
  sin el PIN real. `.env.local` sigue en disco, no versionado (`.gitignore` línea 32
  `.env*` con excepción `!.env.example`); nunca estuvo en el repo.
- `src/lib/imagenes-http.ts` — mapa MIME de imágenes + respuesta con caché; las 3 rutas
  de imágenes quedan como envolturas delgadas.
- Fase 3: `gestor/PantallaCambioPin.tsx`; hooks `gestor/config/useAcceso.ts`,
  `useMiCuenta.ts`, `useDatos.ts`, `useRedes.ts`, `useSpotify.ts`, `useFestival.ts`;
  `gestor/usePanelGestor.ts` (sesión, datos, cajón, lateral),
  `gestor/useNavegacionGestor.ts`; `gestor/ResumenControlAire.tsx`.
- Fase 4: `control-aire-{senal,subidas,colecciones,config}.css` y
  `base-{tokens,radio,responsivo}.css`; los dos originales quedan como `@import`.
- Fase 5: `radio-{config,senal,letras,hook,hooks-consulta}.ts` y
  `respaldo-{tipos,empaquetar,leer,aplicar,instantanea}.ts`; `radio.ts` y `respaldo.ts`
  re-exportan la misma API pública (ningún import tuvo que cambiar).

## 3. Decisiones ambiguas

1. **Pruebas viejas**: conservé `prueba-fase2` (valida zona horaria en
   `guardarFestival` y el enlace de boletos por defecto; única en eso), `prueba-final-entrega`
   (única que arranca vía `npm start` real de punta a punta) y `prueba-actualizacion-1-4`
   (única de la actualización desde 1.4.0). Eliminé solo las dos `repro-*` por huérfanas.
2. **Grupos de API investigados, ninguno es duplicado real**:
   - `listeners` (contador vivo con heartbeat `x-cliente-id`, 503 si es 0) vs
     `oyentes/historial` (histórico 24 h) — datos distintos. La carpeta `oyentes/` no
     tiene `route.ts` propio: no existe una ruta GET `/api/radio/oyentes`.
   - `portada/[archivo]` (portadas de canciones, caché 7 días inmutable) vs
     `albumes/portada/[archivo]` (carátulas de álbum, caché 1 día) — carpetas y
     cabeceras distintas, y las URLs se persisten en la base (`biblioteca.ts:365`,
     `albumes.ts:159`), así que unificarlas rompería datos guardados.
   - `cuenta-foto/[archivo]` (GET estático) vs `cuentas/foto` (POST con permiso) vs
     `mi-cuenta` (GET/PATCH del perfil) — tres pasos de un mismo flujo, no duplicados.
   Lo único duplicado era el mapa `TIPOS_IMAGEN` repetido en 3 rutas; por eso el helper
   `imagenes-http.ts` con las rutas como envolturas.
3. **Biblioteca/Albumes/Cuentas sin dividir**: a diferencia de `Configuracion` (8 concerns
   mezclados en un padre), cada uno es una sola pantalla cuyo estado es intrínseco a su
   interacción (filtros, edición en línea, paginación). Extraer subcomponentes solo
   movería código y añadiría riesgo de regresión visual. Decisión conservadora deliberada.
4. **División del CSS por rangos contiguos**, no por familia: los selectores están
   intercalados y el orden de cascada manda. Verificación: el CSS compilado produce
   **hash SHA-256 idéntico** antes y después de la división.
5. **`respaldo-canciones.ts` quedó sin dividir**: la primera tentativa rompía 17 pruebas
   (importaciones circulares entre los bloques); la revertí completa según la regla de
   parada de la tarea y lo dejo documentado. `radio.ts` y `respaldo.ts` sí quedaron
   divididos con la suite en verde.

## 4. Detectado y NO tocado

- **CSS probablemente muerto** (solo vive en el CSS, sin referencia en TSX): `.solo-lectores`,
  `.fugatti-aviso-enlace`, `.panel-subida-error`, `.panel-auditoria-evento`,
  `.panel-auditoria-lista`, `.panel-modo-boton`, `.panel-modo-grupo`,
  `.panel-modo-opcion`, `.panel-modo-opcion-activa`. No se puede demostrar al 100 %
  (clases dinámicas o futuras), así que van listadas, no borradas.
- **Inconsistencia de versión**: `package.json` y `VERSION_PANEL`
  (`src/app/api/biblioteca/config/route.ts:41`) dicen **2.1.10**, pero el zip entregado
  se llamaba 2.1.11 (los arreglos de letras/copias del turno anterior no subieron la
  versión). `scripts/verificar-versiones.mjs` da "coherentes" porque compara esos dos
  entre sí. No la cambié, como pediste.
- **Mezcla Tailwind + CSS propio**: ~588 `className` de Tailwind junto al CSS propio
  (~910 contando todo el repo) y 13 estilos inline. El criterio que se ve en el código:
  Tailwind para utilidades puntuales dentro del panel, CSS propio para todo lo que
  repite o lleva estados complejos (radio pública completa en `base-radio.css`,
  componentes del panel). No hay línea clara documentada; recomendaría fijar por
  escrito "CSS propio para componentes con nombre `fugatti-*`/`panel-*`, Tailwind solo
  para espaciados flexibles" antes de tocar nada.
- **`prueba-fase2` solapa** parcialmente con `etiqueta` y `evento-fin` (boletos/zona
  horaria); se conserva por sus casos únicos pero sería candidata a fusión futura.

## 5. Fase 6 — dependencias menores

| Paquete | Uso real | Vale la pena quitarlo |
| --- | --- | --- |
| clsx | solo `src/lib/utils.ts` (`cn`) | No. 1 KB, es la base del `cn` que usa todo el panel. |
| tailwind-merge | solo `src/lib/utils.ts` | No. Sin él, `cn` no puede ganar a las clases de Tailwind; reimplementarlo es frágil. |
| class-variance-authority | solo `src/components/ui/toast.tsx` | Marginal. Solo alimenta las variantes del toast; se podría tipar a mano, pero el ahorro (~2 KB) no justifica reescribir un componente estable. |
| @radix-ui/react-toast | solo `src/components/ui/toast.tsx` | No. La accesibilidad (roles, foco, live regions) que da gratis es fácil de romper a mano. |

Recomendación: dejar las cuatro. Son hojas de shadcn/ui estándar; el costo real es
mínimo y quitarlas añade superficie de bugs de a11y y de cascada de clases.

## 6. Verificación antes y después

| Comando | Antes | Después |
| --- | --- | --- |
| `npm ci` | OK (393 paquetes) | OK |
| `npm run lint` | 0 errores, 2 warnings (`no-location-assign-relative-destination` en `useDatos.ts`, preexistente) | idéntico: 0 errores, 2 warnings |
| `npx tsc --noEmit` | 0 errores | 0 errores |
| `npm run build` | OK (standalone) | OK (standalone) |
| `node scripts/correr-pruebas.mjs` | 33/33 | 33/33 |
| CSS compilado | — | hash idéntico tras la división |
| Panel en navegador | — | login con PIN, cambio de PIN obligatorio, 6 secciones y 8 subsecciones de Configuración recorridas, capturas revisadas |

Nota operativa: las pruebas HTTP arrancan su propio servidor con `GESTOR_PIN` de prueba,
y el `.env.local` del proyecto lo pisa. Para correr la suite hay que apartarlo
temporalmente (`mv .env.local /tmp && node scripts/correr-pruebas.mjs && mv back`).
No es un bug del código: `server.js` carga `.env.local` por diseño en producción.

## 7. Cómo continuar

- Dividir `respaldo-canciones.ts` exigiría primero romper la dependencia circular
  `huellaDeRuta`/`partirBiblioteca`/constantes compartidas (quizá un
  `canciones-comun.ts`). Está aislado y probado; no urge.
- La división de CSS y librerías mantiene los archivos originales como re-export
  (`@import` / `export … from`); cuando quieras, los imports de consumidores pueden
  apuntar directo a los archivos nuevos y borrar las envolturas.
