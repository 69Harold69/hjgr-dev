# hjgr.dev

Sitio de Harold García: sistemas, automatizaciones y webs para negocios. Es el enlace de referencia que se manda por WhatsApp y correo.

Sitio estático, HTML, CSS y JavaScript **sin paso de build**: lo que está en el repo es lo que se sirve.

> **Estado:** el sitio está publicado en https://hjgr.dev desde el 2 dic 2026. Lo que sigue pendiente está en los issues abiertos.

## Estructura

| Ruta | Qué es | Estado |
| --- | --- | --- |
| `index.html` | Home, una sola página larga | Listo (#4, #5, #41) |
| `vidrierias/index.html` | Página por giro. **Generada** por `scripts/giros.py` desde `index.html` y `scripts/giros/vidrierias.json`: no se edita a mano | Listo (#8) |
| `privacidad/index.html` | Aviso de privacidad. La fecha «Vigente desde» la escribe `scripts/contacto.py` desde `aviso_vigente` de `scripts/sitio.json` (marcador `PENDIENTE` hasta publicar) | Listo (#10) |
| `404.html`, `sitemap.xml`, `robots.txt` | Página de error y SEO técnico. Datos estructurados (JSON-LD) en la home y en cada página de giro | Listo (#9) |
| `assets/css`, `assets/js`, `assets/fuentes`, `assets/img` | Estilos, scripts, fuentes e imágenes, todo alojado aquí | Listo (#3) |
| `scripts/` | Herramientas (`giros.py`, `versionar.py`, `dominio.py`, `contacto.py`), datos del sitio (`sitio.json`, `hosts-externos.json`, `giros/<giro>.json`) y pruebas (`pruebas/`). El servidor no lo sirve | Listo (#2) |

## Reglas del sitio

- **Trato:** español de México, de usted. Harold trabaja solo: nunca «somos», «nuestro equipo» ni «agencia».
- **Confidencialidad:** ningún nombre de cliente, giro exacto, ciudad ni captura de sistemas de clientes. Tampoco nombres de prospectos ni la tabla de códigos de `/w/<código>`: eso vive fuera del repo.
- **Nada inventado:** sin testimonios, métricas, logos ni años de experiencia. Lo que no existe todavía se marca «Próximamente», sin fecha ni precio.
- **CSP estricta:** `default-src 'self'; img-src 'self' data:; style-src 'self'; font-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Por eso no hay scripts ni estilos en línea (tampoco atributos `style`), ni CDNs, ni formularios; los contactos son enlaces.
- **Funciona sin JavaScript:** todo el texto y los enlaces principales se ven y se usan con JS apagado. El JS solo mejora.
- **Solo tema claro** en el lanzamiento.

## Cómo se trabaja

- Rama por defecto `main`. Nada de commits directos: ramas `claude/<tema>` y PR.
- Worktrees en `.worktrees/` (ignorado por git).
- Un issue por pieza de trabajo, citado en los commits («… (#N)»). La PR dice `Closes #N` para que GitHub lo cierre al mergear.
- Los issues viven en el Project «hjgr.dev».

## Cómo probar

Requisitos: Node 22 o superior, Python 3 (solo biblioteca estándar) y Chromium del sistema. Las pruebas usan Playwright con ese Chromium (`/usr/bin/chromium`, o la ruta de `CHROME_PATH`); no se descarga ningún navegador.

```sh
npm ci --prefix scripts/pruebas   # una sola vez (desde la raíz del repo)
node scripts/pruebas/todo.mjs     # toda la suite, un solo comando
```

`todo.mjs` corre todos los pasos sin detenerse en el primero que falle, imprime un resumen OK/FALLA por paso y sale con código distinto de 0 si algo falla. Opciones: `--raiz DIR` (otro sitio), `--sin-lighthouse` (omite Lighthouse, que es lo más lento), `--corridas N`, `--estricto` (los marcadores `52XXXXXXXXXX` y `PENDIENTE` fallan; úselo antes de publicar) y `--solo-registro`.

**Sin páginas.** Mientras el repo no tenga páginas reales, `todo.mjs` avisa «0 páginas del sitio» y corre los pasos de navegador contra `scripts/pruebas/fixtures/bueno` (el mini sitio de referencia, que debe pasarlo todo), además de revisar del repo real la CSP del README y `dominio`, `versionado` y `contacto`. En cuanto exista un `.html`, todo corre contra el sitio.

Cada prueba descubre sola las páginas (todos los `.html`, sin `scripts/`, `node_modules/` ni `.worktrees/`), acepta `--raiz DIR` y se puede correr suelta, desde `scripts/pruebas/`:

| Comando | Qué comprueba |
| --- | --- |
| `node validar.mjs [--solo regla,...] [--estricto]` | Reglas estáticas: `html-validate`, `csp-estatica`, `csp-readme`, `formularios`, `meta`, `json-ld` (toda página indexable lleva JSON-LD válido, con precios solo de la lista y sin reseñas, teléfono, correo, horario ni calle), `sitemap`, `imagenes`, `enlaces`, `trato` (de usted, también en `<title>`, metadatos, `alt`, `aria-label` y JSON-LD), `voz`, `precios` (además, cada fila de la tabla con sus cifras exactas y ninguna cifra sin `$`), `marcadores` (también «Foto pendiente»), `giros`, `dominio`, `versionado`, `contacto`. `--lista` las enumera |
| `node ocultos.mjs` | El servidor de pruebas imita a Caddy en lo que no sirve: `OCULTOS` igual que producción y `/assets/muestra/`, `scripts/` y los `.md` responden 404 (solo existe la ruta de pruebas `/_pruebas/muestra/`, para la muestra interna en `scripts/pruebas/muestra/`) |
| `node sin-js.mjs` | Con JavaScript apagado, en 1440, 768, 390 y 320 px: `<h1>` y enlaces de contacto visibles, sin scroll horizontal ni texto con opacidad 0 |
| `node tactil.mjs` | En 390 px, todo `a`, `button` y `summary` mide al menos 44×44 px (excepción: atributo `data-tactil-excepcion`) |
| `node foco.mjs` | Tabulando, cada elemento enfocable muestra un indicador de foco visible |
| `node accesibilidad.mjs` | En 1280 y 390 px, con el árbol de accesibilidad de Chromium: títulos sin saltos, un `<main>`, nombre accesible = texto visible en `a`, `button` y `summary`, ningún foco tapado por la barra fija y «Saltar al contenido» que lleva al `<main>` |
| `node contraste.mjs` | Contraste de todo el texto visible con píxeles reales, tema claro: 4.5:1, o 3:1 para texto grande |
| `node animaciones.mjs [--solo-hero] [--solo-escenas] [--solo-saltar]` | Entrada del hero y escenas, en la home y en las páginas de giro, en 1280 y 390 px. Hero: en cada carga, el H1 y su párrafo visibles desde el primer pintado, el LCP es el H1, 3 cursores, termina en 4 s, y «Saltar», scroll o tecla la cortan en menos de 300 ms. Escenas: cada película corre una sola vez y termina sola (3 a 4 s), de 1 a 3 cursores, el texto real nunca se oculta, al final todo queda armado, las tarjetas del carrusel se arman al entrar, y «Saltar», Escape, movimiento reducido, sin JS, impresión, ancla, foco y cambio de tamaño dejan todo armado. También el botón «Saltar animación (Esc)» y las fallas simuladas del JS. Tarda unos 25 minutos |
| `node escenas-comprobar.mjs [--salida DIR]` | Comprobaciones cortas de las escenas con capturas: consola limpia tras recorrer la página, un enlace sigue recibiendo el clic durante una película, foco, Escape, rotar a mitad y que al subir nada vuelva a animarse |
| `node cls.mjs [--max 0]` | Layout Instability con red limitada en 360, 390 y 412 px, recorriendo toda la página (lento, con las secciones armándose, y rápido) |
| `node lighthouse.mjs [--corridas 3]` | Móvil y escritorio, las cuatro categorías, mediana de N corridas; falla por debajo de 95 |
| `node capturas.mjs` | Capturas de página completa en 1440, 768, 390 y 320 px en `scripts/pruebas/salida/` (ignorada por git) |
| `python3 -I test_herramientas.py [--rapido]` | Pruebas de las propias herramientas: `fixtures/bueno` pasa todo y cada `fixtures/malos/<caso>` falla por su regla |
| `node lib/servidor.mjs [--raiz DIR]` | Solo el servidor local, con las cabeceras de producción (también en los 404) |

Herramientas de revisión, fuera de la suite (no salen con error): `grabar-hero.mjs`, `grabar-escena.mjs`, `grabar-recorrido.mjs` y `grabar-carrusel.mjs` graban video con scroll real para revisar a ojo, y `medir-rueda.mjs` informa si el imán de las escenas atrapa la rueda o el gesto táctil.

Herramientas que escriben en los `.html` (todas aceptan `--check`, que no escribe y sale con 1 si algo no coincide, y `--raiz DIR`):

- `python3 scripts/giros.py`: genera cada página de giro (`<giro>/index.html`) desde `index.html` (plantilla, con marcas `data-giro`) y `scripts/giros/<giro>.json`. Esquema en `scripts/giros/LEEME.md`. Si a la plantilla le falta una marca, falla con un mensaje claro y no escribe nada.
- `python3 scripts/versionar.py`: sella `?v=<hash>` en los CSS y JS propios. Córralo cada vez que cambie algo de `assets/css` o `assets/js`.
- `python3 scripts/dominio.py [--origen https://x.y]`: reescribe canonical, `og:url`, `og:image`, Twitter, JSON-LD, `sitemap.xml` y `robots.txt` según `origen` de `scripts/sitio.json`. Los hosts externos permitidos viven en `scripts/hosts-externos.json`.
- `python3 scripts/contacto.py [--exigir-reales]`: escribe el `href` de los `<a data-contacto="whatsapp">` y `<a data-contacto="cal">` a partir de `scripts/sitio.json`; los dos abren en pestaña nueva (`target="_blank" rel="noopener"`). Mientras `whatsapp`, `cal` o `foto` sean marcadores (`52XXXXXXXXXX`, `PENDIENTE`) avisa; `--exigir-reales` falla si queda alguno en `sitio.json` o en cualquier `.html` (también el hueco «Foto pendiente», que se quita a mano de `index.html`).

### Cómo cambiar un texto

Los textos de la home y de los giros salen de DOS fuentes: `index.html` (todo lo que es común) y `scripts/giros/<giro>.json` (titular, tres problemas, título y descripción de cada giro). Nunca edite `<giro>/index.html` a mano: la regla `giros` (y `giros.py --check`) lo detecta.

1. Edite `index.html` o el JSON del giro (o `scripts/sitio.json` para WhatsApp, agenda u origen).
2. Corra, **en este orden**:

```sh
python3 scripts/giros.py      # regenera las páginas de giro desde la plantilla
python3 scripts/contacto.py   # href de los enlaces de WhatsApp y agenda
python3 scripts/dominio.py    # URLs absolutas (canonical, og:*, JSON-LD, sitemap, robots)
python3 scripts/versionar.py  # sello ?v=<hash> de CSS y JS
node scripts/pruebas/todo.mjs
```

El orden importa porque `giros.py` arma cada página con lo que la plantilla tiene en ese momento, y las otras tres herramientas reescriben plantilla y páginas de giro por igual. Así el resultado es estable: correr los cuatro una segunda vez no cambia nada, y `giros.py --check` sigue pasando después de `contacto`, `dominio` y `versionar` (comprueba que la página sea exactamente lo que saldría de la plantilla de hoy). Si cambia solo CSS o JS, basta `versionar.py`.

Un giro nuevo (`fumigadoras`, `uniformes`, `distribuidoras`, `talleres`) es un archivo `scripts/giros/<giro>.json` más su `<loc>` en `sitemap.xml`; después, los cuatro comandos de arriba.

**Entrada del hero y escenas.** La entrada del hero sale en cada carga de la home y de las páginas de giro (arriba del todo, sin movimiento reducido). Cada sección es una o varias escenas (`assets/js/escenas.js`): el texto real se ve en «sombra» (opacidad 0.18) y, cuando la escena queda acomodada por el imán de scroll (`scroll-snap` de proximidad), una película de duración fija (3 a 4 s) lo entinta con hasta 3 cursores que escriben títulos y párrafos y dibujan líneas, marcos y capturas. Cada escena corre una sola vez por carga; lo que se pasa de largo, o lo que asoma a medias al final de la página, se completa al instante. En el carrusel de «Trabajo» (`assets/js/carrusel.js`) la escena arma la primera tarjeta y las demás se arman la primera vez que entran. Al terminar, los cursores se quedan 1 s quietos si no hay scroll. «Saltar» (o Escape) apaga todo en la página durante esa visita. No se guarda nada en el navegador (ni `localStorage` ni cookies): en la siguiente carga vuelve. El cierre («¿Platicamos?») lo sigue armando el motor de `main.js`. Detalle en `assets/css/LEEME.md`.

**Año del pie.** `assets/js/anio.js` (en todas las páginas) cambia el año escrito en `<span data-anio>` por el año en curso cuando ya es mayor; sin JavaScript se ve el año escrito en el HTML.

Si cambia la CSP, cámbiela en este README y en `scripts/pruebas/lib/servidor.mjs`: la regla `csp-readme` exige que sean idénticas.

## Cómo se publica

En resumen:

1. Suite completa en verde y versionado de assets hecho.
2. Tag `publicable-AAAA-MM-DD<letra>` sobre `main`. Un tag publicado no se mueve; una corrección es un tag nuevo.
3. Con la aprobación de Harold para ese cambio, la rama `previa` se lleva a ese mismo commit y el clon de producción se pone en `origin/previa`. Nunca `git pull`.
4. Verificación desde fuera: 200 en cada página, cabeceras, y 404 en los archivos internos.

## Cómo se deshace

- **El sitio:** se regresa `previa` al tag anterior y el clon de producción se pone otra vez en `origin/previa`.
- **El servidor:** restaurar el respaldo del Caddyfile, validarlo como el usuario `caddy` y recargar. El detalle queda documentado junto con el script (#11).

## Pendientes de Harold

Ver #13.
