# Datos por giro

Cada archivo `scripts/giros/<giro>.json` describe una página de giro. El nombre del archivo es la ruta: `vidrierias.json` genera `/vidrierias/` (el archivo `vidrierias/index.html`). El servidor no sirve esta carpeta.

Para crear un giro nuevo (`fumigadoras`, `uniformes`, `distribuidoras`, `talleres`, ...): agregue su JSON, corra `python3 scripts/giros.py` y siga el orden de «Cómo cambiar un texto» del README. Agregue también su enlace en el pie (`index.html`, `privacidad/index.html` y `404.html`): es lo que enlaza los giros entre sí y desde la home. Fuera de eso no hay que tocar nada más (el `sitemap.xml` sí: agregue la URL con su `lastmod`; la regla `sitemap` avisa si falta).

## Esquema

```json
{
  "h1": ["Primera frase", "segunda frase."],
  "titulo": "Texto del <title> y de og:title / twitter:title",
  "descripcion": "Texto de la meta description, de og:description / twitter:description y de la descripción del JSON-LD.",
  "hero": "Opcional: párrafo bajo el titular.",
  "intro_etapas": "Opcional: entrada de la sección de las seis etapas.",
  "preguntas": [{ "pregunta": "¿Opcional?", "respuesta": "Preguntas propias del giro." }],
  "problemas": [
    { "texto": "Primer problema.", "enlace": { "texto": "Sistemas internos", "href": "#sistemas" } },
    { "texto": "Segundo problema." },
    { "texto": "Tercer problema." }
  ]
}
```

| Clave | Obligatoria | Qué es |
| --- | --- | --- |
| `h1` | sí | Texto o lista de frases. Cada frase va en su propio `<span class="hero__frase">` (un bloque propio; el titular no se anima). Todas juntas forman el único `h1` de la página |
| `titulo` | sí | `<title>`, `og:title` y `twitter:title` |
| `descripcion` | sí | `meta description`, `og:description`, `twitter:description` y `description` del nodo `Service` del JSON-LD |
| `hero` | no | Reemplaza el párrafo bajo el `<h1>`. Si falta, queda el de la home |
| `intro_etapas` | no | Reemplaza la entrada (`<p class="seccion__intro">`) bajo el H2 de la sección de las seis etapas. No agrega ninguna sección. Si falta, queda la de la home |
| `preguntas` | no | Lista de `{ "pregunta", "respuesta" }`. Se agregan ANTES de las preguntas generales, con el mismo marcado (`<details class="faq__item">`). No hay JSON-LD de preguntas en el sitio, así que no se toca |
| `problemas` | sí | Exactamente 3 filas, en el orden en que se muestran |
| `h2_problemas` | no | Reemplaza el H2 de los tres problemas («Tres problemas que veo seguido»). Úselo si en ese giro todavía no ha trabajado: el encabezado de la home afirma que los ha visto |
| `h2_etapas` | no | Reemplaza el H2 de la sección de las seis etapas |
| `hoja_etapas` | no | Lista de exactamente 6 nombres para la hoja del hero («Un pedido, de principio a fin») |
| `etapas` | no | Lista de exactamente 6 `{ "nombre", "texto" }`: el nombre y la frase de cada etapa, con las palabras del giro |
| `titulo_otros` | no | Reemplaza el título «Otros sistemas que he construido» (en un giro sin sistema propio, «Otros» afirma de más) |
| `nombre_servicio` | no | `name` del nodo `Service` del JSON-LD. Si falta, queda el de la home |
| `problemas[].texto` | sí | La frase de la fila |
| `problemas[].enlace` | no | `{ "texto", "href" }`. Si falta, la fila conserva el enlace de la home (en la misma posición) |

Cualquier otra clave es un error (así un nombre mal escrito no pasa en silencio). Los textos van en español de México, de usted, sin nombres de clientes ni de prospectos (el repo es público).

## Qué cambia respecto de la home

Cambian: `h1`, los textos de los tres problemas (y sus enlaces si el dato los trae), `<title>`, `meta description`, `canonical`, `og:url/title/description`, `twitter:title/description` y el nodo `Service` del JSON-LD (`@id`, `url`, `description`). Además, la sección de las seis etapas (`#sistemas`) va antes de los problemas. También cambian los tres textos opcionales (`hero`, `intro_etapas` y `preguntas`), si el dato los trae. Todo lo demás (botones, firma, precios, preguntas generales, cierre, pie, animaciones, imagen para compartir; y el texto bajo el titular y la entrada de las etapas si el dato no los trae) es idéntico a `index.html`.

La URL de la página es `<origen>/<giro>/` (con barra final, igual que el `canonical` y el `sitemap.xml`). El origen se toma del `canonical` de `index.html`, así que `dominio.py` lo mantiene al día.

## Las marcas de index.html

La plantilla es `index.html`; los puntos sustituibles llevan `data-giro="..."`. Las marcas NO pasan a la página generada. Si quita una marca (o cambia la estructura de modo que ya no se encuentre), `giros.py` falla con un mensaje claro y no escribe nada.

| Marca | Dónde | Para qué |
| --- | --- | --- |
| `data-giro="h1"` | el `<h1>` | se reemplaza su contenido por las frases de `h1` |
| `data-giro="hero"` | el `<p>` bajo el `<h1>` | se reemplaza su contenido por `hero` (si el dato lo trae) |
| `data-giro="intro-etapas"` | el `<p class="seccion__intro">` de la sección de etapas | se reemplaza su contenido por `intro_etapas` (si el dato lo trae) |
| `data-giro="faq"` | el `<div class="faq">` | `preguntas` se insertan al inicio |
| `data-giro="problemas"` | la `<section>` de los tres problemas | delimita dónde están las filas; las etapas se colocan antes de ella |
| `data-giro="problema"` | cada `<li>` de problema (3) | su `<p class="problemas__frase">` y su `<a>` se sustituyen |
| `data-giro="etapas"` | la `<section id="sistemas">` | es la que sube antes de los problemas |
| `data-giro="h2-problemas"`, `"h2-etapas"`, `"titulo-otros"` | el H2 de problemas, el H2 de etapas y el H3 de «otros sistemas» | se reemplaza su texto si el dato trae `h2_problemas`, `h2_etapas` o `titulo_otros` |
| `data-giro="hoja-etapas"` | el `<ol class="etapas">` de la hoja del hero | sus 6 `<li>` toman los nombres de `hoja_etapas` |
| `data-giro="lista-etapas"` | el `<ol class="proceso__lista">` | cada etapa toma `nombre` y `texto` de `etapas`; los atributos de sus `<p>` se conservan |
| `data-giro="json-ld"` | el `<script type="application/ld+json">` | su `@graph` debe tener un único nodo `Service`; se le cambian `@id`, `url` y `description` |

El `<head>` se encuentra por nombres estándar, sin marcas: `<title>`, `meta name="description"`, `link rel="canonical"`, `meta property="og:url|og:title|og:description"` y `meta name="twitter:title|twitter:description"` (cada uno exactamente una vez).

## Cómo se mantiene al día

`giros.py --check` (también la regla `giros` de `validar.mjs`) compara cada `<giro>/index.html` con lo que generarían hoy `index.html` y su JSON. Falla si alguien editó la página a mano, si cambió la plantilla sin regenerar o si queda una página generada cuyo JSON ya no existe (bórrela junto con su `<loc>` del sitemap). Orden de las herramientas al cambiar un texto: `giros.py`, `contacto.py`, `dominio.py`, `versionar.py` (ver README).
