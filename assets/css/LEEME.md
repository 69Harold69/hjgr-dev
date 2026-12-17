# CSS del sitio

Orden de carga: `tokens.css`, `fuentes.css`, `base.css`, `componentes.css`. Solo tema claro, sin JavaScript, sin estilos en línea. Capas: `base < componentes < utilidades` (declaradas en `tokens.css`).
Convención de nombres: `.bloque`, `.bloque__elemento`, `.bloque--variante`, `.u-utilidad`.

## Componentes y clases

| Clase | Uso |
|---|---|
| `.contenedor` | Ancho máximo con márgenes laterales de 24 px (celular) o 56 px (escritorio, desde 1024 px). |
| `.rejilla`, `.rejilla--2`, `.rejilla--3` | Columnas automáticas, 40 px de hueco (dejan sitio a las marcas de corte). |
| `.seccion` | Aire vertical de una sección. |
| `.pila`, `.pila--grande` | Separa verticalmente a los hijos directos. |
| `.solo-lectores`, `.salto` | Texto solo para lectores de pantalla; enlace para saltar al contenido. |
| `.boton` | Botón principal: único con relleno naranja, texto `--ink`, 44 px mínimo. |
| `.boton--secundario` | Con `.boton`: borde de 1 px en tinta, sin relleno; en hover se rellena de tinta. |
| `.enlace-accion` | Enlace de acción con área táctil de 44 px. |
| `.prosa` | Columna de lectura (42 rem) para páginas de texto largo: separa hijos, h1 a `--titulo-2`, h2 a `--titulo-3` con más aire arriba, listas con hueco. Solo en `/privacidad/` |
| `.etiqueta`, `.etiqueta--guia` | Texto chico Geist 500 en `--muted`; la variante añade una línea guía naranja de 1 px. |
| `.nombre`, `.precio` | Hedvig fuera de los títulos (nombre y precios). |
| `.hoja` | Hoja de papel (`--paper-hi`) con `--shadow-sheet`. |
| `.marcas` + 4 `<span class="marcas__esq marcas__esq--nw|ne|sw|se" aria-hidden="true">` | Marcas de corte: 8 líneas de 1 px; se abren 4 px con hover o foco interno (solo `transform`). |
| `.u-puntos` | Retícula de puntos de 24 px; solo para barra, hero y cierre. |
| `.banda`, `.banda--tinta` | Banda `--paper-2`; banda de tinta con texto `--paper` (una por página). |
| `.fila`, `.fila__etiqueta`, `.fila__valor` | Fila con línea de 1 px (`--rule`). |
| `.captura`, `.captura__img`, `.captura__pie` | Tarjeta de captura: imagen 6/5, `object-position: top`, con `.marcas`. |

## Contraste medido (WCAG, razón de luminancia relativa)

Todo texto requiere 4.5:1.

| Texto | paper | paper-2 | paper-3 | paper-hi |
|---|---|---|---|---|
| `--ink` | 17.94 | 16.36 | 14.72 | 18.83 |
| `--ink-2` | 10.86 | 9.90 | 8.91 | 11.40 |
| `--muted` | 5.76 | 5.25 | 4.72 | 6.04 |

| Par | Razón |
|---|---|
| `--paper` sobre `--ink` (banda de tinta) | 17.94 |
| Texto del botón principal `--ink` sobre `--accent` | 6.37 |
| (descartado) blanco sobre `--accent` | 3.05, no cumple |
| `--focus` sobre paper / paper-2 / paper-3 / paper-hi | 5.41 / 4.93 / 4.44 / 5.68 |
| `--focus` sobre `--ink` (anillo en banda de tinta) | aprox. 3.3 (no es texto; requisito 3:1) |

Todos los pares de texto pedidos cumplen. `--focus` sobre `--paper-3` (4.44) no es texto, pero queda por debajo de 4.5.

## Animaciones de la home (#7, #31)

Las dirige `assets/js/inicio.js` (clásico, en `<head>`; decide y pone `js-entrada`, `js-secciones` y `js-escenas` en `<html>`) y `assets/js/main.js` (módulo; dibuja los cursores del hero y del cierre y carga `escenas.js`). Las secciones intermedias y el pie ya NO las arma el motor descrito en «Secciones» (ver «Escenas», al final): esa viñeta describe el origen (#31) y hoy solo rige para el cierre. El CSS vive al final de `home.css`.

- Los estados «desarmados» existen SOLO bajo `.js-entrada` (hero) y `.js-secciones` (secciones), y solo con `prefers-reduced-motion: no-preference` (las secciones, además, solo en `@media screen`). Sin JS, con movimiento reducido, al imprimir o si algo falla, todo está armado.
- **Hero.** `.js-entrada` trae su propia salida a los 2.5 s (`@keyframes entrada-seguro`, con `forwards`) por si el JS que la quita no llegara a correr; `inicio.js` además la quita con un temporizador de 2.5 s. Cuando `main.js` toma el control pone `entrada-activa`: el CSS retira su respaldo y la entrada (3.9 s) la termina `main.js`. El titular y su párrafo no se animan (el LCP es el H1).
- **Secciones.** Cada `main > section` (menos el hero y la banda de la frase, que no tiene nada visual que armar) está «desarmada» mientras no tenga `.armada`: sus líneas, bordes y sombras de tarjetas y hojas, marcas de corte, capturas, líneas de la tabla de precios, la línea de las etapas y el resaltado del diagnóstico están ocultos desde el primer pintado. El borde de tarjetas y hojas es un anillo de 1 px en `box-shadow` (junto a la sombra de siempre; decisión nueva, no cambia medidas); el trazo que dibujan las capas (`.arma-capa--anillo`) es ese mismo anillo, con el mismo radio, recortado con `clip-path` por una banda por lado, así que al terminar no hay salto en las esquinas. Lo que se dibuja son capas (pseudo-elementos o `div.arma-capa` creados por JS, `aria-hidden`) animadas solo con `transform`, `opacity` y `clip-path`; los bordes y sombras reales se ocultan (el fondo de las tarjetas se queda: el texto conserva su contraste) y vuelven al quedar armada. El texto nunca se esconde. Un `IntersectionObserver` deja «activa» la sección cuando su borde superior ya entró ~10 % de la altura de la pantalla, pero NO arma nada por tiempo: cada paso (pieza o grupo de piezas) tiene un centinela (`.arma-centinela`, invisible, con `data-estado` para las pruebas) observado por su propio `IntersectionObserver` y arranca, con su cursor, cuando SU pieza está a la vista (o sus primeros ~140 px si es muy alta; sin la barra de arriba ni los últimos 60 px). Una pieza que sigue abajo espera sin armar; una que ya quedó arriba de la pantalla se arma al instante sin cursor; al final de la página (un solo `scroll` con pausa de 90 ms, sin lecturas por cuadro) lo que ya no puede subir más se arma donde está. Al redimensionar o rotar lo que está en curso se completa al instante y el criterio celular/escritorio se reevalúa; mientras corre el hero no se arma nada. Enfocar con el teclado dentro de una sección sin armar la arma al instante.
- **Pasos sincronizados.** Cada sección es una lista de pasos (cursor, inicio, duración, recorrido, piezas); de ella salen, con los mismos tiempos y easing lineal, el recorrido del cursor y cada pieza: tarjetas y hojas (el cursor recorre el borde y el borde se dibuja detrás; luego la sombra), marcas de corte (se pegan al llegar el cursor), capturas (clip-path en diagonal que sigue al cursor), tabla de precios (un cursor traza las líneas de arriba abajo, otro barre el resaltado). Un paso solo arranca cuando su pieza está a la vista y la cola global de cursores le da lugar (celular: 2 cursores en toda la pantalla; escritorio: 3; el lugar va por orden de llegada de la pieza y un cursor cede el suyo, al terminar un paso, si otra pieza lleva más tiempo esperando). Si varias piezas a la vista esperan al mismo cursor, sus pasos se aprietan (a ~900 ms en escritorio y ~700 ms en celular). Las etiquetas cambian de lado (o se ocultan) para no pasar sobre h2, h3 ni nombres de etapa.
- Cada sección anima cerca de 4 s en escritorio (≈3–3.9 s medidos; cómo trabajo ≈2.1 s porque sus cuatro hojas están a la vez y se aprietan) y 2.5 s en celular (≈2–2.5 s; ≤ 767 px; decisión del dueño: que se lea como un dibujo, no como un barrido), sin contar las esperas a que su pieza esté a la vista; 4 s / 2.5 s son además el tope: un gobernador por sección cuenta el tiempo real de animación (cursores en paralelo cuentan una vez) y aprieta lo que falta si ya se gastó. Los pasos base se estiran (hasta ×11; con solape de cursores 3.4 en escritorio y 1.6 en celular) o se comprimen para repartirse en ese tiempo, con una pausa breve (~110–275 ms) entre piezas; un paso dura hasta 1.4 s en escritorio y 1.3 s en celular; ningún paso dura menos de 180 ms (prueba, `minPaso`). Sus cursores viven en `.cursores-seccion`, capa `aria-hidden`, `pointer-events: none` y `overflow: clip`, dentro de la sección (no cambia el layout ni genera scroll horizontal). Lo armado por sección: problemas (filete y líneas de las filas), sistemas (línea de las seis etapas con sus marcas, y las filas), trabajo (borde, sombra y marcas de cada tarjeta, y la captura), cómo trabajo (borde y sombra de cada hoja y línea naranja bajo cada número), precios (líneas de la tabla y resaltado del diagnóstico), quién (marcas de la foto y líneas de las preguntas) y cierre (línea naranja del título y filete de arriba).
- **«Saltar».** Un solo botón (`.entrada__saltar`, «Saltar animación (Esc)», primer hijo de `<body>` y primer Tab, fondo sólido, 28 px visibles con caja táctil de 44 px, esquina fija abajo a la derecha con margen seguro) sale con el hero y con cada sección que se arma, y se queda 1.5 s después; Escape hace lo mismo. Apaga los cursores en toda la página durante esa visita (quita `js-secciones`: todo queda armado al instante). Sin memoria: en la siguiente carga vuelven.
- Respaldos: si a los 4 s `main.js` no puso `secciones-activa`, `inicio.js` quita `js-secciones` y todo queda armado; si `main.js` falla, él mismo la quita. Si el visitante activa «reducir movimiento» a mitad de la visita, `main.js` apaga todo como con «Saltar».
- Solo `transform`, `opacity` y `clip-path`; las animaciones se crean con la Web Animations API (también sobre pseudo-elementos), no con `style`, así que la CSP no se toca. No hay memoria de visitas (ni `localStorage` ni cookies).
- `.entrada` (cursores del hero), `.cursores-seccion`, `.cursor`, `.cursor__rol`, `.entrada__todos` y `.entrada__saltar` los crea el JS y los quita al terminar.

## Escenas de #sistemas (#41)

`#sistemas` ya no la arma el motor de secciones: la dirige `assets/js/escenas.js` (se carga desde `main.js` con `import()` y, si falla, la sección queda armada). Desde la tercera ronda (más abajo) también arma problemas, trabajo, cómo trabajo, precios, quién y el pie; el motor de secciones de arriba solo conserva el cierre (`¿Platicamos?`). La banda oscura «No publico nombres…» no se anima.

- **Imán (solo CSS).** Con `escenas-activa` en `<html>` (la pone el JS; solo con movimiento normal y en pantalla): `scroll-snap-type: y proximity` y `scroll-snap-align: start` únicamente en el `h2`, en el título «Otros sistemas…» y, en celular (≤ 767.98 px), en la etapa 4. `scroll-padding-top` (ya existente) deja libre la barra. No hay `scroll-snap-stop` ni JS que mueva el scroll. Escenas: escritorio = título + entrada + las seis etapas, y la lista; celular = título + entrada + etapas 1-3, etapas 4-6, y la lista.
- **Arranque.** La película solo corre con la escena acomodada: `scrollend` (o 140 ms sin scroll) con su ancla a ±30 px de `scroll-padding-top` y ≥ 60 % de su tramo a la vista; sin imán que la acomode, tras 450 ms quieto si ≥ 75 % está a la vista y su ancla está en la mitad de arriba. Una escena que se pasa de largo (o que sale de pantalla mientras corre) se completa al instante; al cambiar de tamaño, con foco dentro, «Saltar» o Escape también (Saltar y Escape además apagan el imán en esa carga).
- **Película fija.** 3.5 s (≥ 768 px) y 3 s (celular), con máximo 3 y 2 cursores. Títulos letra por letra, párrafos palabra por palabra, líneas y marcas como en las demás secciones.
- **Texto.** El original nunca se modifica: bajo `js-escenas` está en `opacity: 0` hasta que su bandera (`esc-1`, `esc-2`, `esc-3` en la sección) se arma. Mientras corre, el texto aparece en una copia `aria-hidden` (misma caja y tipografía, cortada en letras o palabras) dentro de `.cursores-seccion`, que se quita al terminar. Si la copia no mide igual que el original, se revela el bloque entero.
- **Respaldo.** `inicio.js` quita `js-escenas` a los 4 s si `main.js` no puso `escenas-activa`.


### Escenas: sombra, composición y hero (#41, segunda ronda)

- **Sombra.** Bajo `js-escenas` (y solo con movimiento normal y en pantalla) el texto, las marcas, la línea y los bordes de una escena pendiente se ven siempre a `--esc-sombra` (0.18); la película los «entinta» (la línea con una copia `.esc-tinta`). Nunca hay bloque vacío.
- **Composición.** `escenas.js` mide al cargar/redimensionar y reparte el aire sobrante con márgenes reales (`.esc-sup`, `.esc-inf`) y `scroll-margin-top` (`--esc-m`) en las anclas (`.esc-ancla`); queda aplicada (`esc-compuesta`) aunque «Saltar» apague las escenas. En celular elige k (etapas que caben con el título); el resto va con «Otros sistemas» en la segunda escena.
- **Hero.** El titular (LCP) no se toca; el párrafo, los botones, la firma y el texto de la hoja están en sombra bajo `js-entrada` (`-webkit-text-fill-color`) y los cursores los escriben con una copia `aria-hidden` dentro de `.entrada`. La entrada dura 4 s como máximo.
- Grabadores: `scripts/pruebas/grabar-escena.mjs` y `scripts/pruebas/grabar-hero.mjs`.

### Escenas de las demás secciones (#41, tercera ronda)

`escenas.js` ya no tiene código copiado por sección: una escena se describe con DATOS (`GENERICAS`, al principio del archivo; `#sistemas` conserva sus secuencias a mano porque su aspecto está aprobado). Cubre `problemas` (`section[aria-labelledby="problemas-titulo"]`: la home y `/vidrierias/` la traen en distinto lugar y sin el mismo `data-giro`), `#trabajo`, `#como-trabajo`, `#precios`, `#quien` y el pie (`body > footer.pie`). Queda fuera, sin tocar: el hero, la banda oscura y el cierre (siguen con `main.js`).

- **Datos.** Cada sección lista UNIDADES en orden de lectura (`caja`/`cada`: selector del bloque; `escribe`: texto con modo `letras` para títulos o `palabras` para párrafos, celdas, enlaces y preguntas; `tarjeta`, `captura`, `marcas`, `linea`, `lineaSup`, `numero`, `raya`, `fila`, `resalta` y `previo`: lo que se dibuja). Sumar una sección es sumar su entrada. Los textos con enlaces dentro (el párrafo del plugin de Linux) se copian con su estructura para que no cambie su aspecto al terminar.
- **Partir.** `partir()` junta las unidades contiguas que caben bajo la barra (alto útil = pantalla − `scroll-padding-top`; se tolera 8 % de más antes de partir, p. ej. «Trabajo» a 1280×800) con programación dinámica: primero el menor número de escenas y después el menor aire sobrante (el de una escena que no es la última pesa 4 veces). Las unidades lado a lado (las dos tarjetas, las cuatro hojas) viajan juntas. Resultado medido: escritorio 1280×800 = problemas 1, trabajo 1, cómo trabajo 1, precios 2, quién 1, pie 1; celular 390×844 = problemas 1, trabajo 2, cómo trabajo 2, precios 2, quién 2, pie 1.
- **Componer.** `componerGenerica()` pone `esc-ancla` (imán, con `--esc-m` como `scroll-margin-top`) en la primera unidad de cada escena y reparte el aire: abajo, lo que cabe sin dejar asomar la escena siguiente (`hueco − 6 px`) y el resto arriba; márgenes reales (`esc-sup`, `esc-inf`) solo si el aire pasa del relleno de la sección. Las reglas de `home.css` ya no dependen de `#sistemas` (`.esc-ancla`, `.esc-compuesta .esc-sup/.esc-inf`).
- **Sombra por elemento.** Todo lo pendiente se ve a `--esc-sombra` (0.18): títulos, textos, enlaces, celdas, preguntas (`opacity` en `h2, h3, p, summary, th, td, .enlace-accion` bajo `js-escenas` y mientras el elemento no tenga `.esc-ok`), el borde de las tarjetas, las líneas (borde real tenue y la línea de tinta se dibuja encima con un pseudo-elemento `scaleX`) y las imágenes (una máscara de dos tonos, 0.18 / 1, cuyo frente en diagonal sigue al cursor; sin recortar ni cambiar medidas). Al terminar su escena, todo lo que está dentro de sus unidades recibe `.esc-ok` y vuelve a su aspecto real en el mismo cuadro en que se quita la capa de cursores: sin saltos. El texto real nunca se toca (lectores de pantalla); la copia que se entinta es `aria-hidden`.
- **Película.** `secuenciaGenerica()` calcula tiempos naturales por cursor (texto: Procesos y, en escritorio con dos columnas con texto, Soporte; dibujos: Backend) y los reparte a ritmo parejo: todos terminan juntos, sin huecos. Duración 3.5 s en escritorio y 3 s en celular (el pie, de poco texto, 85 % de eso). Lo que queda debajo del borde de la pantalla no se escribe (se entinta al terminar). El título se rotula arriba y, si arriba queda tapado por la barra, debajo. **Etiquetas:** cada 20 ms se comprueba que la etiqueta o la flecha de un cursor no toque las de otro; si se tocan, la etiqueta del que corresponde pasa arriba, a la izquierda o arriba a la izquierda de golpe (no se desliza).
- **Motor.** Una película a la vez en toda la página; no arranca mientras el motor viejo (el cierre) tenga cursores en pantalla (reintenta cada 300 ms) ni mientras corre el hero. `escena-inicio`/`escena-fin` burbujean (`detail`: `id`, `sec`, `ms`) y `<html>` lleva `data-escena-en-curso`; cada sección lleva `data-escenas` (las ya armadas), `data-esc-n`/`data-esc-plan` (cuántas escenas y su alto). Foco de teclado en una sección, rotar, «Saltar» o Escape la completan; con `prefers-reduced-motion`, sin JS o al imprimir, todo armado, sin sombra y sin imán.
- **Pruebas manuales** (sin la suite): `scripts/pruebas/grabar-recorrido.mjs` (recorrido completo con rueda de 110 px o gestos táctiles por CDP; anota arranque y fin de cada escena y cuenta cuadros con cursores encimados), `scripts/pruebas/medir-rueda.mjs` (4 ritmos de rueda y 3 de gestos: deben terminar en el final con `retrocesos: 0`) y `scripts/pruebas/escenas-comprobar.mjs` (consola limpia, movimiento reducido, sin JS, foco, enlaces durante la película y Escape).

### Carrusel de #trabajo (prototipo, #41)

- **Base solo CSS.** `ul.carrusel__pista` (`tabindex="0"`, `aria-label`) con `overflow-x: auto` y `scroll-snap-type: x mandatory`; cada `li` mide 78 % del contenedor (86 % en celular, ≤ 767 px) y se asoma la siguiente. Desde 900 px la tarjeta es ancha (captura 6/5 a la izquierda, texto a la derecha) porque la captura apilada a 78 % no cabría bajo la barra. El relleno de la pista (con márgenes negativos que lo compensan) deja sitio a las marcas de corte y a la sombra. Sin JS se desliza con dedo, rueda/trackpad horizontal y teclado.
- **Con JS** (`assets/js/carrusel.js`): botones «Anterior»/«Siguiente» y contador mono «01 / 03» dentro de `.carrusel__mandos` (su fila se reserva con `@media (scripting: enabled)`: CLS cero). Con botones, `carrusel.js` anima el desplazamiento (450 ms) mientras `escenas.js` corre el cursor «arrastra»; al asentarse el imán en otra tarjeta (dedo, rueda, teclado) solo se arma la tarjeta.
- **Escenas.** La escena inicial de #trabajo arma solo la primera tarjeta (`resto: "carrusel"` en `GENERICAS`); las demás se quedan en sombra y las arma `secuenciaTarjeta` (~1.25 s) cuando `carrusel.js` dispara `carrusel-tarjeta` en `document`. El motor mide con la pista ya en el destino y la devuelve a su sitio en la misma tarea (sin pintar). Una tarjeta armada no se anima otra vez; con movimiento reducido, «Saltar», Escape o foco dentro de la tarjeta todo está armado.
