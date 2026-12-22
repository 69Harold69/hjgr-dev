/*
 * escenas.js (#41): las secciones de la home como ESCENAS, sin librerías.
 *
 *  - Imán: el CSS (scroll-snap-type: y proximity, solo con la clase escenas-activa) acomoda cada escena al soltar el scroll. Aquí NO se mueve el scroll.
 *  - Arranque: la película de una escena solo arranca cuando la escena ya quedó acomodada (scrollend o quietud del scroll, y su ancla
 *    cerca de scroll-padding-top). Si se pasa de largo sin detenerse, se completa al instante; si se va hacia arriba, igual.
 *  - La película es una línea de tiempo FIJA (~3.5 s en escritorio, ~3 s en celular): no depende del scroll, sin colas ni esperas por pieza.
 *  - Los cursores arman TODO: títulos letra por letra, párrafos palabra por palabra, líneas, marcos, marcas y capturas como en el resto del sitio.
 *  - El texto real nunca se toca: se ve en «sombra» (CSS, solo bajo js-escenas) y la película lo «entinta» con una copia aria-hidden dentro
 *    de la capa de cursores, cortada en letras/palabras. Al terminar la copia se quita y el original queda a plena tinta.
 *
 * Una escena es DATOS: la sección (selector) y sus UNIDADES (bloques en orden de lectura: qué se escribe y qué se dibuja de cada uno; ver
 * GENERICAS). El motor reparte las unidades en escenas que caben bajo la barra (partir), compone el aire (componerGenerica) y arma la película
 * (secuenciaGenerica). #sistemas conserva sus secuencias a mano (etapas con su línea) porque su aspecto ya está aprobado.
 * Todo vive en memoria; no se guarda nada entre cargas.
 */
const html = document.documentElement;
const esChico = () => matchMedia("(max-width: 767.98px)").matches; // el mismo corte que usa el sitio para las etapas
const esTableta = () => matchMedia("(min-width: 768px) and (max-width: 1099.98px)").matches; // etapas en 3 columnas x 2 filas
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const INICIO = 150; // ms: aire antes del primer gesto (el cursor entra con un fundido)
const LINGER = 1000; // ms: al terminar una película los cursores se quedan quietos y visibles en su última posición, si no hay scroll, antes de desvanecerse
const SALIDA = 110; // ms: fundido del cursor al entrar y salir
const SALTO = 450; // ms: si un cursor espera más que esto entre dos gestos, sale y vuelve a entrar en vez de viajar
const QUIETO = 100; // ms de scroll quieto para dar por acomodada la escena
const QUIETO_LARGO = 450; // ms: sin acomodarse, si la mitad o más de la escena está a la vista
const SOMBRA = 0.18; // opacidad de la «sombra» del texto y las marcas de una escena pendiente (la misma de --esc-sombra en home.css)
const PASO_ET = 20; // ms entre muestras de la etiqueta de un cursor (ver crearPelicula)
const TOLERANCIA = 0.08; // una escena puede pasarse 8 % del alto útil antes de partirla (lo que asoma abajo se entinta al terminar)

/* Propiedades tipográficas que se copian a la capa de texto para que mida EXACTAMENTE lo mismo que el original. */
const PROPS = [
  "font-family", "font-size", "font-weight", "font-style", "font-stretch", "font-variation-settings", "font-feature-settings",
  "font-kerning", "font-variant-ligatures", "font-variant-numeric", "font-optical-sizing", "letter-spacing", "word-spacing", "line-height",
  "text-align", "text-transform", "text-wrap", "white-space", "hyphens", "word-break", "overflow-wrap", "color", "text-indent",
  "text-rendering", "padding-top", "padding-right", "padding-bottom", "padding-left", "text-decoration-line", "text-decoration-color",
  "text-decoration-thickness", "text-underline-offset",
];
/* Lo que una etiqueta en línea (un enlace dentro de un párrafo) aporta al aspecto de su texto. */
const PROPS_EN_LINEA = ["color", "font-weight", "font-style", "font-family", "text-decoration-line", "text-decoration-color", "text-decoration-thickness", "text-underline-offset"];

const $ = (s, sel) => s.querySelector(sel);
const $$ = (s, sel) => [...s.querySelectorAll(sel)];
const etapas = (s) => $$(s, ".proceso__etapa");
const enPantalla = (el) => el.getBoundingClientRect().top < innerHeight - 16; // lo que queda bajo el borde de abajo no hace falta escribirlo: se entinta al terminar
const arribaPx = () => parseFloat(getComputedStyle(html).scrollPaddingTop) || 88;

/* ---------------------------------------------------------------------------------------------
   #sistemas: sus escenas se describen a mano (sus secuencias siguen siendo las aprobadas)
   --------------------------------------------------------------------------------------------- */
/* Plan del corte en escenas. Escritorio y tableta (≥ 768 px): [título + entrada + seis etapas] y [lista].
   Celular: [título + entrada + etapas 1..k] y [etapas k+1..6 + «Otros sistemas»]; k sale de MEDIR (ver componerSistemas): el máximo que cabe bajo la barra
   (si caben las seis, k = 6 y la lista es una escena aparte). */
const plan = { k: 6 };
function escenasDe() {
  if (!esChico() || plan.k >= 6) {
    const dur = esChico() ? 3400 : 4000;
    return [
      { id: "etapas", banderas: [1, 2], ancla: (s) => $(s, "h2"), tramo: (s) => [$(s, "h2"), $(s, ".proceso")], dur, secuencia: secuenciaEtapas },
      { id: "lista", banderas: [3], ancla: (s) => $(s, ".sistemas__titulo"), tramo: (s) => [$(s, ".sistemas__titulo"), $(s, ".filas")], dur: esChico() ? 3400 : 3500, secuencia: secuenciaLista },
    ];
  }
  const k = plan.k;
  return [
    { id: `etapas-1-${k}`, banderas: [1], ancla: (s) => $(s, "h2"), tramo: (s) => [$(s, "h2"), etapas(s)[k - 1]], dur: 3400, secuencia: secuenciaEtapas, desde: 0, hasta: k, conTitulo: true },
    { id: `etapas-${k + 1}-6-y-lista`, banderas: [2, 3], ancla: (s) => etapas(s)[k], tramo: (s) => [etapas(s)[k], $(s, ".filas")], dur: 3400, secuencia: secuenciaFinal, desde: k, hasta: 6, conTitulo: false },
  ];
}

/* Etapas: marca -> nombre -> descripción, una tras otra y a ritmo parejo hasta el final. `t` = cuándo empieza la primera, `FIN` = cuándo termina la última.
   Un cursor escribe (c.texto), otro va por la línea y las marcas, por delante (c.linea). */
function etapasEn(h, def, t, FIN, c) {
  const { chico } = h;
  const lis = etapas(h.sec).slice(def.desde ?? 0, def.hasta ?? 6);
  const todas = etapas(h.sec);
  const marcas = lis.map((li) => $(li, ".proceso__marca"));
  const raya = $(h.sec, ".proceso__linea");
  // La línea está escalada a 0 mientras se arma: su caja real sale de offsetTop/Left (que ignoran transform), no de getBoundingClientRect.
  const P = h.r($(h.sec, ".proceso"));
  const L = { l: P.l + raya.offsetLeft, t: P.t + raya.offsetTop, w: raya.offsetWidth, h: raya.offsetHeight };
  L.cx = L.l + L.w / 2;
  const vertical = chico;
  const tableta = !chico && esTableta();
  const n = lis.length;
  const slot = (FIN - t) / n;
  const tMarca = (j) => Math.max(INICIO + 100, t + j * slot - 0.75 * slot); // la marca llega antes que el texto de su etapa
  const q = marcas.map(h.r);
  const pos = (m) => (vertical ? m.cy : m.cx);
  const origen = vertical ? L.t : L.l;
  const largo = vertical ? L.h : L.w;
  const f = q.map((m, j) => (tableta ? j / (q.length - 1) : clamp((pos(m) - origen) / largo, 0, 1))); // tableta: dos filas bajo una sola escala, el avance va por marca
  const eje = vertical ? "scaleY" : "scaleX";
  const kf = []; // [t, progreso]
  if (vertical) {
    const sigue = todas[def.hasta ?? 6];
    const alto = (def.hasta ?? 6) < 6 ? (h.r(lis[lis.length - 1]).b + h.r(sigue).t) / 2 : q[q.length - 1].cy; // hasta la mitad del hueco con la etapa que sigue
    const fFin = clamp((alto - origen) / largo, 0, 1);
    if (def.desde) {
      const aPrev = h.r(todas[def.desde - 1]);
      const yIni = (aPrev.b + h.r(lis[0]).t) / 2;
      kf.push([INICIO, clamp((yIni - origen) / largo, 0, 1)]);
      h.punto(c.linea, INICIO, L.cx, yIni);
    } else kf.push([tMarca(0) - 40, 0]);
    q.forEach((m, j) => {
      kf.push([tMarca(j), f[j]]);
      h.punto(c.linea, tMarca(j), L.cx, m.cy);
    });
    const tFin = tMarca(q.length - 1) + 0.6 * slot;
    kf.push([tFin, fFin]);
    h.punto(c.linea, tFin, L.cx, alto);
    if (!def.hasta || def.hasta >= 6) kf.push([tFin + 1, 1]);
  } else {
    kf.push([tMarca(0) - 40, 0]);
    q.forEach((m, j) => {
      kf.push([tMarca(j), f[j]]);
      h.punto(c.linea, tMarca(j), m.cx, L.t + 0.5);
    });
    kf.push([tMarca(q.length - 1) + 1, 1]);
    h.etiqueta(c.linea, "arriba"); // la etiqueta de la línea va arriba: no pasa sobre el nombre de la etapa
  }
  h.recorrido(raya, kf, eje);
  lis.forEach((li, j) => {
    const s = t + j * slot;
    h.aparece(marcas[j], tMarca(j), 120);
    h.letras(c.texto, $(li, ".nombre"), s, s + 0.3 * slot);
    h.palabras(c.texto, $(li, "p:not(.nombre)"), s + 0.34 * slot, s + 0.98 * slot);
  });
}

/* Escena de las etapas: título (letras, ~1 s) -> entrada (palabras, ~0.8 s; en escritorio se solapa con el final del título) -> etapas.
   Escritorio: c0 el título, c1 la entrada y las etapas, c2 la línea. Celular: c0 escribe todo, c1 la línea. */
function secuenciaEtapas(h, def) {
  const { chico } = h;
  let t = INICIO;
  if (def.conTitulo ?? true) {
    const tFinTitulo = INICIO + (chico ? 900 : 1000);
    h.letras(0, $(h.sec, "h2"), INICIO, tFinTitulo, "bloque");
    const ini = chico ? tFinTitulo : tFinTitulo - 250;
    t = ini + (chico ? 750 : 800);
    h.palabras(chico ? 0 : 1, $(h.sec, ".seccion__intro"), ini, t);
  }
  etapasEn(h, def, t, def.dur - SALIDA - 20, chico ? { texto: 0, linea: 1 } : { texto: 1, linea: 2 });
}

/* Lista de «Otros sistemas»: el título lo escribe c.texto; cada fila: su línea (c.linea, por delante), luego su nombre (letras) y su descripción (palabras). */
function listaEn(h, t, FIN, c) {
  const chico = h.chico;
  const todas = $$(h.sec, ".filas .fila");
  const filas = todas.filter(enPantalla);
  if (!filas.length) filas.push(todas[0]);
  const tTitulo = t + (chico ? 600 : 800);
  h.letras(c.texto, $(h.sec, ".sistemas__titulo"), t, tTitulo, "bloque");
  const t0 = tTitulo - 100;
  const slot = (FIN - t0) / filas.length;
  filas.forEach((fila, i) => {
    const T = t0 + i * slot;
    const q = h.r(fila);
    const tr = Math.min(160, 0.4 * slot);
    // La línea de esta fila la traza el cursor de líneas dos filas antes de que el otro la escriba: así sus etiquetas no se encuentran.
    const tL = i < 2 ? t0 - (2 - i) * 0.45 * slot : T - 2 * slot + 0.02 * slot; // dos filas por delante del texto
    h.trazo(c.linea, fila, "::before", q.l, q.r, q.t, tL, tL + tr);
    h.letras(c.texto, $(fila, ".fila__etiqueta"), T, T + 0.3 * slot);
    h.palabras(c.texto, $(fila, ".fila__valor"), T + 0.34 * slot, T + 0.98 * slot);
    if (filas.length === todas.length && i === filas.length - 1) h.trazo(c.linea, fila, "::after", q.l, q.r, q.b, FIN - 20 - tr, FIN - 20, true);
  });
  h.etiqueta(c.linea, "arriba");
}
function secuenciaLista(h, def) {
  listaEn(h, INICIO, def.dur - SALIDA - 20, { texto: 0, linea: 1 });
}
/* Celular, escena 2: las etapas que faltan y, a continuación, «Otros sistemas» como parte de la misma escena. */
function secuenciaFinal(h, def) {
  const n = (def.hasta ?? 6) - (def.desde ?? 0);
  const c = { texto: 0, linea: 1 };
  const tE = INICIO + n * 400;
  etapasEn(h, def, INICIO, tE, c);
  listaEn(h, tE, def.dur - SALIDA - 20, c);
}

/* ---------------------------------------------------------------------------------------------
   Las demás secciones: escenas descritas con DATOS
   ---------------------------------------------------------------------------------------------
   Cada sección lista sus UNIDADES en orden de lectura. Una unidad es un bloque que no se parte entre dos escenas:
     caja / cada   selector del bloque (uno, o uno por cada coincidencia); su caja decide cuánto mide la escena.
     escribe       [[modo, selector, etiqueta]]: texto que escriben los cursores. modo: "letras" (títulos) o "palabras" (párrafos, celdas, enlaces).
                   El selector "&" es el propio bloque. Todo texto sin escribir sigue en sombra hasta que su escena termina.
     tarjeta       borde (anillo recortado), sombra y marcas de corte de la tarjeta, con un cursor recorriendo el borde.
     captura       selector de la imagen que se revela en diagonal (máscara que sigue al cursor); marcas: solo las marcas de corte.
     linea         "::after": la línea de abajo del bloque; lineaSup: selector cuyo ::before es una línea de arriba.
     numero        el número (contador ::before) del bloque aparece; raya: la línea naranja bajo ese número.
     fila / resalta  líneas de la tabla de precios (capas) y el resaltado de la fila del diagnóstico.
     previo        [["linea", selector, pseudo]] o [["capaTinta", selector]]: líneas que cuelgan de un contenedor y se trazan con el primer bloque.
     ok            otros elementos que también quedan a plena tinta cuando termina la escena ("&sec" = la sección).
   Todo lo que está dentro de un bloque recibe .esc-ok al terminar su escena (el CSS lo deja de ver en sombra). */
const ROL_ARRASTRA = { clase: "arrastra", texto: "arrastra" }; // el cursor que arrastra la pista del carrusel
const L = "letras";
const P = "palabras";
const GENERICAS = [
  {
    clave: "problemas",
    sel: 'main > section[aria-labelledby="problemas-titulo"]',
    unidades: [
      { caja: "h2", escribe: [[L, "&", "bloque"]] },
      { cada: ".problemas__fila", numero: true, linea: "::after", escribe: [[P, ".problemas__frase"], [P, ".enlace-accion"]], previo: [["linea", ".problemas", "::before"]], ok: [".problemas"] },
    ],
  },
  {
    clave: "trabajo",
    sel: "#trabajo",
    carrusel: true, // la escena arma solo la primera tarjeta; las demás las arma carrusel.js al entrar (secuenciaTarjeta)
    unidades: [
      { caja: "h2", escribe: [[L, "&", "bloque"]] },
      { cada: ".trabajo", resto: "carrusel", tarjeta: true, captura: ".captura__img", lineaSup: ".captura__cuerpo", escribe: [[L, "h3"], [P, ".captura__cuerpo p"], [P, ".enlace-accion"]] },
    ],
  },
  {
    clave: "como",
    sel: "#como-trabajo",
    unidades: [
      { caja: "h2", escribe: [[L, "&", "bloque"]] },
      { cada: ".paso", tarjeta: true, numero: true, raya: true, escribe: [[L, "h3"], [P, "p"]] },
    ],
  },
  {
    clave: "precios",
    sel: "#precios",
    unidades: [
      { caja: "h2", escribe: [[L, "&", "bloque"]] },
      { cada: ".tabla tr", fila: true, resalta: true, escribe: [[L, "th"], [P, "td"]], previo: [["capaTinta", ".tabla"]], ok: [".tabla", ".tabla caption"] },
      { caja: ".precios__notas", escribe: [[P, "p"]] },
    ],
  },
  {
    clave: "quien",
    sel: "#quien",
    unidades: [
      { caja: "h2", escribe: [[L, "&", "bloque"]] },
      { caja: ".foto", marcas: true, captura: ".foto__img" },
      { cada: ".quien__texto > p", escribe: [[P, "&"]] },
      { caja: ".quien__faq", escribe: [[L, "&"]] },
      { cada: ".faq__item", linea: "::after", escribe: [[P, "summary"]], previo: [["linea", ".faq", "::before"]], ok: [".faq"] },
    ],
  },
  {
    clave: "pie",
    sel: "body > footer.pie",
    sinAncla: true,
    unidades: [{ cada: ".pie__interior p", escribe: [[P, "&"]], previo: [["linea", "&sec", "::before"]], ok: ["&sec", ".pie__interior"] }],
  },
];
const SECCIONES = [{ clave: "sistemas", sel: "#sistemas", sistemas: true }, ...GENERICAS];

/* Expande los datos de una sección en unidades medibles (con sus textos y elementos). */
function unidadesDe(sec, conf) {
  const us = [];
  const huerfanos = [];
  for (const d of conf.unidades) {
    const els = d.cada ? $$(sec, d.cada) : [$(sec, d.caja)];
    let primero = true;
    els.forEach((el, i) => {
      if (!el) return;
      const q = el.getBoundingClientRect();
      const ok = [el, ...$$(el, "*")];
      if (i === 0) (d.ok || []).forEach((s) => (s === "&sec" ? ok.push(sec) : ok.push(...$$(sec, s))));
      if (q.height < 4 || q.width < 4) {
        huerfanos.push(...ok); // oculto a la vista (p. ej. el encabezado de la tabla en celular): queda a tinta con la primera escena
        return;
      }
      const textos = (d.escribe || []).flatMap(([modo, sel, etq]) => (sel === "&" ? [el] : $$(el, sel)).map((t) => ({ modo, el: t, etq })));
      us.push({ d, el, i, textos, ok, primero });
      primero = false;
    });
  }
  return { us, huerfanos };
}

/* Escenas = trozos contiguos de unidades que caben en el alto útil A. Las unidades que comparten renglón (dos tarjetas lado a lado) viajan juntas.
   Programación dinámica: primero el menor número de escenas; a igualdad, la que deja menos aire sobrante repartido. */
function partir(us, A, y0) {
  const rc = (u) => {
    const q = u.el.getBoundingClientRect();
    return { top: q.top - y0, bottom: q.bottom - y0, left: q.left };
  };
  const paq = [];
  for (const u of us) {
    const q = rc(u);
    const p = paq[paq.length - 1];
    if (p && q.top < p.bottom - 2) {
      p.us.push(u);
      p.bottom = Math.max(p.bottom, q.bottom);
    } else paq.push({ us: [u], top: q.top, bottom: q.bottom });
  }
  const n = paq.length;
  const dp = Array(n + 1).fill(Infinity);
  const prev = Array(n + 1).fill(0);
  dp[0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 0; j < i; j++) {
      const H = paq[i - 1].bottom - paq[j].top;
      if (H > A * (1 + TOLERANCIA) && i - j > 1) continue;
      const costo = dp[j] + 1e6 + (i < n ? 4 : 1) * Math.max(0, A - H) ** 2; // el aire que sobra en una escena que no es la última queda arriba, vacío: pesa más
      if (costo < dp[i]) {
        dp[i] = costo;
        prev[i] = j;
      }
    }
  }
  const grupos = [];
  for (let i = n; i > 0; i = prev[i]) grupos.unshift(paq.slice(prev[i], i));
  return grupos.map((g) => ({ paq: g, us: g.flatMap((p) => p.us), top: g[0].top, bottom: Math.max(...g.map((p) => p.bottom)), rc }));
}

/* Carril de texto de cada unidad de un renglón: la primera columna con texto escribe el cursor 0 y la segunda el 2 (en celular todo va con el 0). */
function asignarCarriles(grupo) {
  grupo.paq.forEach((p) => {
    const cols = [];
    p.us.forEach((u) => {
      u.col = Math.round(grupo.rc(u).left / 24);
      if (u.textos.length && !cols.includes(u.col)) cols.push(u.col);
    });
    cols.sort((a, b) => a - b);
    p.us.forEach((u) => (u.carril = cols.indexOf(u.col) % 2 === 1 ? 2 : 0));
  });
}

/* ---------------------------------------------------------------------------------------------
   Secuencia de una escena descrita con datos
   --------------------------------------------------------------------------------------------- */
const natTexto = (tx) => (tx.modo === L ? Math.max(180, tx.el.textContent.trim().length * 24) : Math.max(220, tx.el.textContent.trim().length * 7 + 60));

/* Qué hay que dibujar de una unidad: [{ nat, hacer(t0, t1) }] en el orden en que conviene hacerlo (el cursor 1 dibuja). */
function graficosDe(h, u) {
  const sec = h.sec;
  const g = [];
  const d = u.d;
  if (u.primero) {
    (d.previo || []).forEach(([tipo, sel, pseudo]) => {
      const el = sel === "&sec" ? sec : $(sec, sel);
      if (!el) return;
      if (tipo === "linea") g.push({ nat: 240, hacer: (t0, t1) => ((q) => h.trazo(1, el, pseudo, q.l, q.r, q.t, t0, t1))(h.r(el)) });
      else g.push({ nat: 240, hacer: (t0, t1) => ((q) => h.capaLinea(1, q.l, q.r, q.t, t0, t1, "arma-capa--ink", false))(h.r(el)) });
    });
  }
  const esq = $$(u.el, ".marcas__esq");
  if (d.tarjeta) g.push({ nat: esq.length ? 720 : 450, hacer: (t0, t1) => h.tarjeta(1, u.el, t0, t1, esq) });
  if (d.marcas) g.push({ nat: 300, hacer: (t0, t1) => h.marcas(1, u.el, esq, t0, t1) });
  if (d.captura) {
    const img = $(u.el, d.captura);
    if (img) g.push({ nat: 480, hacer: (t0, t1) => h.mascara(1, img, t0, t1) });
  }
  if (d.numero) g.push({ nat: 110, hacer: (t0, t1) => h.numero(1, u.el, t0, t1) });
  if (d.raya) g.push({ nat: 220, hacer: (t0, t1) => h.raya(1, u.el, t0, t1) });
  if (d.lineaSup) {
    const el = $(u.el, d.lineaSup);
    if (el) {
      const cs = getComputedStyle(el);
      const vertical = parseFloat(cs.borderLeftWidth) > 0 && !(parseFloat(cs.borderTopWidth) > 0);
      if (vertical) g.push({ nat: 200, hacer: (t0, t1) => ((q) => h.trazoV(1, el, "::before", q.l, q.t, q.b, t0, t1))(h.r(el)) });
      else g.push({ nat: 200, hacer: (t0, t1) => ((q) => h.trazo(1, el, "::before", q.l, q.r, q.t, t0, t1))(h.r(el)) });
    }
  }
  if (d.linea) g.push({ nat: 220, hacer: (t0, t1) => ((q) => h.trazo(1, u.el, d.linea, q.l, q.r, q.b, t0, t1))(h.r(u.el)) });
  if (d.fila) {
    const tabla = $(sec, ".tabla");
    g.push({
      nat: 170,
      hacer: (t0, t1) => {
        const q = h.r(u.el);
        const tq = h.r(tabla);
        h.capaLinea(1, tq.l, tq.r, q.b - 1, t0, t1, "", u.i % 2 === 1);
      },
    });
  }
  if (d.resalta && u.el.classList.contains("tabla__destacada")) g.push({ nat: 440, hacer: (t0, t1) => h.resalta(1, u.el, t0, t1) });
  return g;
}

/* La película de una escena con datos. Tiempos «naturales» por cursor (texto: 0 y 2; dibujo: 1) que se reparten a ritmo parejo en la duración de
   la escena: todos los cursores terminan juntos, sin huecos. */
function secuenciaGenerica(h, def) {
  const chico = h.chico;
  const Dmax = chico ? 3000 : 3500;
  let us = def.unidades.filter(enPantallaU);
  if (!us.length) us = [def.unidades[0]];
  const tT = [0, 0, 0];
  let tG = 0;
  const pasos = [];
  for (const u of us) {
    const ct = chico ? 0 : u.carril;
    const gf = graficosDe(h, u);
    const s0 = tT[ct];
    let g0 = Math.max(tG, s0 - 120);
    const gIni = g0;
    for (const g of gf) {
      pasos.push({ cur: 1, t0: g0, t1: g0 + g.nat, g });
      g0 += g.nat;
    }
    tG = g0;
    let s = Math.max(s0, gIni + (gf.length ? Math.min(gf[0].nat, 300) * 0.4 : 0));
    for (const tx of u.textos) {
      const nat = natTexto(tx);
      pasos.push({ cur: ct, t0: s, t1: s + nat, tx });
      s += nat + 30;
    }
    tT[ct] = s;
  }
  const fin = Math.max(tG, tT[0], tT[2], 1);
  const cola = SALIDA + 20;
  const meta = clamp(INICIO + cola + fin * 2.2, Dmax * 0.85, Dmax);
  const f = Math.max(0.3, (meta - INICIO - cola) / fin);
  h.dur(Math.round(INICIO + cola + fin * f));
  for (const p of pasos) {
    const t0 = INICIO + p.t0 * f;
    const t1 = INICIO + p.t1 * f;
    if (p.tx) h.texto(p.tx.modo, p.cur, p.tx.el, t0, t1, p.tx.etq);
    else p.g.hacer(t0, t1);
  }
}
const enPantallaU = (u) => enPantalla(u.el);

/* Tarjeta del carrusel que entra (~1.25 s): un cursor «arrastra» la pista 450 ms (cursor 3, de derecha a izquierda si avanza) y, al llegar la tarjeta,
   el cursor 1 dibuja (borde, captura en diagonal, línea) y el 0 escribe el texto, más rápido que la escena inicial. Las medidas son las del DESTINO:
   el motor mide con la pista ya en su sitio final (ver el oyente de carrusel-tarjeta). */
function secuenciaTarjeta(h, def) {
  const det = def.det || {};
  const u = def.unidades[0];
  const ARR = 450; // lo que dura el arrastre (y el desplazamiento de la pista, que mueve carrusel.js)
  const T0 = 380;
  const FIN = 1120;
  const pr = h.r(det.pista || u.el.closest("ul"));
  const q = h.r(u.el);
  const dir = det.dir || 1;
  const run = clamp(Math.abs((det.hacia ?? 0) - (det.desde ?? 0)) || pr.w * 0.5, 140, pr.w - 160);
  const x0 = dir > 0 ? pr.r - 90 : pr.l + 90;
  const y = q.t + q.h * 0.35;
  [0, 0.25, 0.5, 0.75, 1].forEach((k) => h.punto(3, k * ARR, x0 - dir * run * (1 - (1 - k) ** 3), y));
  const gf = graficosDe(h, u);
  let tg = 0;
  const pg = gf.map((g) => ({ g, t0: (tg += g.nat) - g.nat, t1: tg }));
  let ts = 0;
  const pt = u.textos.map((tx) => {
    const nat = natTexto(tx);
    ts += nat + 30;
    return { tx, t0: ts - nat - 30, t1: ts - 30 };
  });
  const fg = (FIN - T0) / Math.max(1, tg);
  const ft = (FIN - T0 - 60) / Math.max(1, ts - 30);
  pg.forEach((p) => p.g.hacer(T0 + p.t0 * fg, T0 + p.t1 * fg));
  pt.forEach((p) => h.texto(p.tx.modo, 0, p.tx.el, T0 + 60 + p.t0 * ft, T0 + 60 + p.t1 * ft, p.tx.etq));
  h.dur(FIN + SALIDA + 20);
}

/* ---------------------------------------------------------------------------------------------
   Composición de una sección descrita con datos: reparte en escenas, centra cada una y deja el imán
   --------------------------------------------------------------------------------------------- */
const MARCAS = ["--esc-sup", "--esc-inf", "--esc-m"];
function limpiarCompuesta(sec) {
  $$(sec, ".esc-ancla, .esc-sup, .esc-inf, .esc-p2").forEach((el) => {
    el.classList.remove("esc-ancla", "esc-libre", "esc-sup", "esc-inf", "esc-p2");
    MARCAS.forEach((v) => el.style.removeProperty(v));
  });
}
const poner = (el, cls, vars) => {
  if (cls) el.classList.add(cls);
  Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, `${Math.max(0, Math.round(v))}px`));
};

function componerGenerica(S) {
  const { sec, conf } = S;
  limpiarCompuesta(sec);
  const hechas = unidadesDe(sec, conf);
  const { huerfanos } = hechas;
  const resto = hechas.us.filter((u) => u.d.resto && u.i > 0); // carrusel: tarjetas que no entran en la escena inicial
  const us = hechas.us.filter((u) => !resto.includes(u));
  S.extras = resto.map((u) => {
    const def = {
      id: `${conf.clave}-t${u.i + 1}`,
      S,
      sec,
      li: u.el.closest("li"),
      unidades: [u],
      elementos: u.ok,
      dur: 1250,
      secuencia: secuenciaTarjeta,
      ancla: () => null,
      caja: () => {
        const q = u.el.getBoundingClientRect();
        return { top: q.top, bottom: q.bottom, h: q.height };
      },
    };
    def.listo = u.ok.every((e) => e.classList.contains("esc-ok"));
    return def;
  });
  const ySec = sec.getBoundingClientRect().top;
  const A = Math.min(innerHeight, html.clientHeight || innerHeight) - arribaPx();
  const grupos = partir(us, conf.sinAncla ? 1e6 : A, ySec);
  grupos.forEach(asignarCarriles);
  // Carrusel: los botones cuelgan debajo de la tarjeta; se cuentan en la altura de su escena para que el centrado los deje lejos del borde y del botón «Saltar».
  const mandos = conf.carrusel && $(sec, ".carrusel__mandos");
  if (mandos && getComputedStyle(mandos).display !== "none") {
    const fondo = mandos.getBoundingClientRect().bottom - ySec + (esChico() ? 56 : 0); // en celular, además, aire para que el botón «Saltar» (abajo a la derecha) no tape «Siguiente»
    const g = grupos.find((x) => x.us.some((u) => u.d.resto));
    if (g && fondo > g.bottom) g.bottom = fondo;
  }
  const cont = $(sec, ".contenedor");
  const primero = cont && cont.firstElementChild;
  const ultimo = cont && cont.lastElementChild;
  const n = grupos.length;
  if (!conf.sinAncla && primero && ultimo) {
    const padArr = primero.getBoundingClientRect().top - ySec;
    const padAbj = sec.getBoundingClientRect().bottom - ultimo.getBoundingClientRect().bottom;
    grupos.forEach((g, i) => {
      const e = Math.max(0, A - (g.bottom - g.top));
      const gap = i < n - 1 ? grupos[i + 1].top - g.bottom : 0;
      const B = i < n - 1 ? Math.min(Math.floor(e / 2), Math.max(0, gap - 6)) : Math.floor(e / 2); // el aire de abajo no deja asomar la escena siguiente
      const T = e - B;
      poner(g.us[0].el, "esc-ancla", { "--esc-m": T });
      if (i === 0 && T > padArr) poner(primero, "esc-sup", { "--esc-sup": T - padArr });
      if (i === n - 1 && B > padAbj) poner(ultimo, "esc-inf", { "--esc-inf": B - padAbj });
    });
  }
  const Dmax = esChico() ? 3000 : 3500;
  S.defs = grupos.map((g, i) => {
    const elementos = [...new Set([...g.us.flatMap((u) => u.ok), ...(i === 0 ? huerfanos : [])])];
    const def = {
      id: `${conf.clave}-${i + 1}`,
      S,
      sec,
      unidades: g.us,
      elementos,
      dur: Dmax,
      secuencia: secuenciaGenerica,
      ancla: () => (conf.sinAncla ? null : g.us[0].el),
      caja: () => {
        const qs = g.us.map((u) => u.el.getBoundingClientRect());
        const top = Math.min(...qs.map((q) => q.top));
        const bottom = Math.max(...qs.map((q) => q.bottom));
        return { top, bottom, h: bottom - top };
      },
    };
    def.listo = elementos.every((e) => e.classList.contains("esc-ok"));
    return def;
  });
  sec.classList.add("esc-compuesta");
  sec.dataset.escN = String(n);
  sec.dataset.escPlan = grupos.map((g) => Math.round(g.bottom - g.top)).join(",");
}

/* ---------------------------------------------------------------------------------------------
   Película: construye (y reproduce) la línea de tiempo de una escena
   --------------------------------------------------------------------------------------------- */
function crearPelicula(api, sec, def, { rapido }) {
  const chico = esChico();
  let D = def.dur;
  const caja = sec.getBoundingClientRect();
  const r = (el) => {
    const q = el.getBoundingClientRect();
    return { l: q.left - caja.left, r: q.right - caja.left, t: q.top - caja.top, b: q.bottom - caja.top, w: q.width, h: q.height, cx: q.left - caja.left + q.width / 2, cy: q.top - caja.top + q.height / 2 };
  };
  const capa = document.createElement("div");
  capa.className = "cursores-seccion";
  capa.setAttribute("aria-hidden", "true");
  if (!rapido) sec.append(capa); // en el documento desde el inicio: la copia del texto se mide ahí
  const generica = !!def.unidades;
  const cursoresAnim = []; // animaciones de los cursores: sobreviven a soltar() para que se queden quietos al terminar
  const efimeras = []; // letras, palabras y recorrido del cursor: se cancelan al terminar
  const visuales = generica ? efimeras : []; // #sistemas: líneas y marcas se quedan (fill) hasta que la sección queda armada
  const clones = []; // copias de la línea de etapas que la «entintan»: se quedan hasta que la sección queda armada
  const pistas = [[], [], [], []]; // por cursor: [t, x, y, dy de la etiqueta | undefined]
  const rotulos = ["", "", "", ""]; // posición de la etiqueta del cursor
  const fantasmas = [];
  const crea = (el, pseudo, kf, t0, t1, easing = "linear") => el.animate(kf, { delay: t0, duration: Math.max(1, t1 - t0), fill: "both", easing, ...(pseudo ? { pseudoElement: pseudo } : {}) });

  /* Posición del primer o último carácter visible de un bloque (para comprobar que la copia cae justo encima del original). */
  const rectCar = (raiz, ultimo) => {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    let nodo = null;
    let tn;
    while ((tn = w.nextNode())) {
      if (/\S/.test(tn.textContent)) {
        nodo = tn;
        if (!ultimo) break;
      }
    }
    if (!nodo) return null;
    const txt = nodo.textContent;
    let i = ultimo ? txt.length - 1 : 0;
    while (i > 0 && i < txt.length - 1 && /\s/.test(txt[i])) i += ultimo ? -1 : 1;
    const rg = document.createRange();
    rg.setStart(nodo, i);
    rg.setEnd(nodo, i + 1);
    return rg.getBoundingClientRect();
  };

  /* Copia exacta del texto de un bloque (misma caja y tipografía, enlaces incluidos) cortada en unidades; no toca el original. */
  function fantasma(el, modo) {
    const q = el.getBoundingClientRect();
    if (q.width < 1 || q.height < 1) return null;
    const pc = getComputedStyle(el, "::before").content;
    if (pc && pc !== "none" && pc !== "normal") return null; // celdas con etiqueta (celular): se revelan enteras
    const cs = getComputedStyle(el);
    const ov = document.createElement("div");
    ov.className = "esc-fantasma";
    PROPS.forEach((p) => ov.style.setProperty(p, cs.getPropertyValue(p)));
    const flex = /flex/.test(cs.display);
    if (flex) {
      ov.style.setProperty("display", "flex");
      ["align-items", "justify-content", "min-height", "column-gap"].forEach((p) => ov.style.setProperty(p, cs.getPropertyValue(p)));
    }
    ov.style.position = "absolute";
    ov.style.left = `${q.left - caja.left}px`;
    ov.style.top = `${q.top - caja.top}px`;
    ov.style.width = `${q.width}px`;
    ov.style.margin = "0";
    ov.style.boxSizing = "border-box";
    ov.style.pointerEvents = "none";
    const unidades = [];
    const trocea = (txt, padre) =>
      txt.split(/(\s+)/).forEach((tr) => {
        if (!tr) return;
        if (/^\s+$/.test(tr)) return padre.append(document.createTextNode(" "));
        if (modo === "palabras") {
          const sp = document.createElement("span");
          sp.textContent = tr;
          padre.append(sp);
          unidades.push(sp);
        } else
          for (const ch of tr) {
            const sp = document.createElement("span");
            sp.textContent = ch;
            padre.append(sp);
            unidades.push(sp);
          }
      });
    const construye = (nodo, padre) => {
      nodo.childNodes.forEach((n) => {
        if (n.nodeType === 3) trocea(n.textContent, padre);
        else if (n.nodeType === 1 && n.getAttribute("aria-hidden") !== "true") {
          const sp = document.createElement("span");
          const cn = getComputedStyle(n);
          PROPS_EN_LINEA.forEach((p) => sp.style.setProperty(p, cn.getPropertyValue(p)));
          padre.append(sp);
          construye(n, sp);
        }
      });
    };
    let raiz = ov;
    if (flex) {
      raiz = document.createElement("span");
      ov.append(raiz);
    }
    construye(el, raiz);
    capa.append(ov);
    // La copia debe caer EXACTAMENTE sobre el original: se alinea con el primer carácter y se comprueba con el último.
    const o1 = rectCar(el, false);
    const m1 = rectCar(ov, false);
    if (o1 && m1 && unidades.length) {
      const dx = o1.left - m1.left;
      const dy = o1.top - m1.top;
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        ov.style.left = `${q.left - caja.left + dx}px`;
        ov.style.top = `${q.top - caja.top + dy}px`;
      }
      const o2 = rectCar(el, true);
      const m2 = rectCar(ov, true);
      if (o2 && m2 && Math.abs(o2.left - m2.left) <= 3 && Math.abs(o2.top - m2.top) <= 2) {
        fantasmas.push(ov);
        return unidades;
      }
    }
    ov.remove(); // no mide igual: se revela el bloque entero (nunca se arriesga el diseño)
    return null;
  }

  const h = {
    sec,
    chico,
    dur(ms) {
      D = ms;
      def.dur = ms;
    },
    r,
    punto(c, t, x, y) {
      pistas[c].push([t, x, y]);
    },
    etiqueta(c, donde) {
      rotulos[c] = donde;
    },
    /* Texto que se escribe: unidad a unidad entre t0 y t1, con el cursor c detrás de cada una. */
    texto(modo, c, el, t0, t1, etq) {
      if (rapido) return;
      const us = fantasma(el, modo);
      if (!us) {
        efimeras.push(crea(el, null, { opacity: [SOMBRA, 1] }, t0, t1));
        const q = r(el);
        h.punto(c, t0, q.l, q.cy);
        h.punto(c, t1, q.r, q.cy);
        return;
      }
      const n = us.length;
      const b = r(el);
      const cabeArriba = el.getBoundingClientRect().top - 30 >= arribaPx() + 2; // si arriba queda tapado por la barra, la etiqueta va debajo del bloque
      us.forEach((u, i) => {
        const t = t0 + (i * (t1 - t0)) / n;
        efimeras.push(crea(u, null, { opacity: [0, 1] }, t, t + 40));
        const q = u.getBoundingClientRect();
        // La punta queda justo después de la unidad que acaba de aparecer, a la altura de su base.
        const y = q.bottom - caja.top - 3;
        // etq "bloque": la etiqueta queda fija sobre el bloque (o bajo él), no encima del texto que se escribe
        pistas[c].push([t, q.right - caja.left + 1, y, etq === "bloque" ? (cabeArriba ? b.t - 28 - (y + 19) : b.b + 6 - (y + 20)) : undefined]);
      });
    },
    letras(c, el, t0, t1, etq) {
      h.texto("letras", c, el, t0, t1, etq);
    },
    palabras(c, el, t0, t1, etq) {
      h.texto("palabras", c, el, t0, t1, etq);
    },
    /* Línea (pseudo-elemento) que crece de x0 a x1 con el cursor en la punta. */
    trazo(c, el, pseudo, x0, x1, y, t0, t1, sinCursor) {
      visuales.push(crea(el, pseudo, { transform: ["scaleX(0)", "scaleX(1)"] }, t0, t1));
      if (sinCursor) return;
      h.punto(c, t0, x0, y);
      h.punto(c, t1, x1, y);
    },
    /* Línea vertical (pseudo-elemento) que crece de y0 a y1 con el cursor en la punta (la línea entre captura y texto de la tarjeta ancha). */
    trazoV(c, el, pseudo, x, y0, y1, t0, t1) {
      visuales.push(crea(el, pseudo, { transform: ["scaleY(0)", "scaleY(1)"] }, t0, t1));
      h.punto(c, t0, x, y0);
      h.punto(c, t1, x, y1);
    },
    /* Un elemento que crece/escala a lo largo de varios instantes [t, progreso] (la línea de las etapas). */
    recorrido(raya, kf, eje) {
      // La línea de siempre queda como sombra tenue (CSS); esta copia, a opacidad plena, es la que se dibuja encima.
      const el = raya.cloneNode(true);
      el.classList.add("esc-tinta");
      raya.after(el);
      clones.push(el);
      const t0 = kf[0][0];
      const t1 = kf[kf.length - 1][0];
      const dur = Math.max(1, t1 - t0);
      let ult = -1;
      const frames = kf.map(([t, p]) => {
        const off = Math.max(ult + 1e-6, clamp((t - t0) / dur, 0, 1));
        ult = off;
        return { offset: off, transform: `${eje}(${p})` };
      });
      visuales.push(el.animate(frames, { delay: t0, duration: dur, fill: "both", easing: "linear" }));
    },
    aparece(el, t, dur) {
      visuales.push(crea(el, null, { opacity: [SOMBRA, 1] }, Math.max(0, t), Math.max(0, t) + dur));
    },

    /* ----- Piezas de las escenas descritas con datos (todas efímeras: al terminar, .esc-ok devuelve el aspecto real) ----- */
    capa(clase, l, t, w, hg) {
      const d = document.createElement("div");
      d.className = `arma-capa ${clase}`.trim();
      d.style.setProperty("left", `${l}px`);
      d.style.setProperty("top", `${t}px`);
      d.style.setProperty("width", `${w}px`);
      d.style.setProperty("height", `${hg}px`);
      capa.append(d);
      return d;
    },
    /* Línea suelta (capa) de x0 a x1 en y; `atras`: la traza de derecha a izquierda. */
    capaLinea(c, x0, x1, y, t0, t1, clase, atras) {
      const d = h.capa(`${clase} ${atras ? "arma-capa--der" : ""}`, x0, y, x1 - x0, 1);
      efimeras.push(crea(d, null, { transform: ["scaleX(0)", "scaleX(1)"] }, t0, t1));
      h.punto(c, t0, atras ? x1 : x0, y);
      h.punto(c, t1, atras ? x0 : x1, y);
    },
    /* Marcas de corte: cada una se pega al llegar el cursor. */
    marcas(c, el, esq, t0, t1) {
      const q = r(el);
      const sitios = [[q.l, q.t], [q.r, q.t], [q.l, q.b], [q.r, q.b]]; // nw, ne, sw, se (el orden del HTML)
      const orden = [0, 1, 3, 2];
      const M = (t1 - t0) / 4;
      orden.forEach((k, n) => {
        const t = t0 + n * M;
        h.punto(c, t, sitios[k][0], sitios[k][1]);
        if (esq[k]) efimeras.push(crea(esq[k], null, { opacity: [SOMBRA, 1], transform: ["scale(2.2)", "scale(1)"] }, t, t + M * 0.8));
      });
      h.punto(c, t1, sitios[orden[3]][0], sitios[orden[3]][1]);
    },
    /* Tarjeta u hoja: el cursor recorre el borde y el anillo (el mismo del estado final) se dibuja detrás; luego la sombra y las marcas. */
    tarjeta(c, el, t0, t1, esq) {
      const q = r(el);
      const w = q.w;
      const hg = q.h;
      const k = (t1 - t0) / (esq.length ? 720 : 450);
      const T = 85 * k;
      const S = 110 * k;
      const M = 70 * k;
      const anillo = (kf, dt) => efimeras.push(crea(h.capa("arma-capa--anillo", q.l, q.t, w, hg), null, { clipPath: kf }, t0 + dt, t0 + dt + T));
      anillo([`inset(-2px ${w + 2}px ${hg - 4}px -2px)`, `inset(-2px -2px ${hg - 4}px -2px)`], 0);
      anillo([`inset(-2px -2px ${hg + 2}px ${w - 4}px)`, `inset(-2px -2px -2px ${w - 4}px)`], T);
      anillo([`inset(${hg - 4}px -2px -2px ${w + 2}px)`, `inset(${hg - 4}px -2px -2px -2px)`], 2 * T);
      anillo([`inset(${hg + 2}px ${w - 4}px -2px -2px)`, `inset(-2px ${w - 4}px -2px -2px)`], 3 * T);
      [[0, q.l, q.t], [T, q.r, q.t], [2 * T, q.r, q.b], [3 * T, q.l, q.b], [4 * T, q.l, q.t]].forEach(([dt, x, y]) => h.punto(c, t0 + dt, x, y));
      efimeras.push(crea(h.capa("arma-capa--sombra", q.l, q.t, w, hg), null, { opacity: [0, 1] }, t0 + 4 * T, t0 + 4 * T + S));
      let fin = 4 * T + S;
      if (esq.length) {
        const sitios = [[q.l, q.t], [q.r, q.t], [q.l, q.b], [q.r, q.b]];
        [0, 1, 3, 2].forEach((kk) => {
          h.punto(c, t0 + fin, sitios[kk][0], sitios[kk][1]);
          if (esq[kk]) efimeras.push(crea(esq[kk], null, { opacity: [SOMBRA, 1], transform: ["scale(2.2)", "scale(1)"] }, t0 + fin, t0 + fin + M * 0.8));
          fin += M;
        });
      }
      h.punto(c, t0 + fin, q.l, q.t);
    },
    /* Imagen que se revela en diagonal: una máscara de dos tonos (sombra / plena) cuyo frente sigue al cursor de la esquina de arriba a la de abajo. */
    mascara(c, img, t0, t1) {
      const q = r(img);
      efimeras.push(crea(img, null, { maskPosition: ["75% 75%", "25% 25%"] }, t0, t1));
      h.punto(c, t0, q.l, q.t);
      h.punto(c, t1, q.r, q.b);
    },
    /* Contador ::before (el número) de un bloque: pasa de sombra a tinta cuando el cursor llega. */
    numero(c, el, t0, t1) {
      const q = r(el);
      const cs = getComputedStyle(el);
      efimeras.push(crea(el, "::before", { opacity: [SOMBRA, 1] }, t0, t1));
      h.punto(c, t0, q.l + parseFloat(cs.paddingLeft) + 8, q.t + parseFloat(cs.paddingTop) + 16);
      h.punto(c, t1, q.l + parseFloat(cs.paddingLeft) + 8, q.t + parseFloat(cs.paddingTop) + 16);
    },
    /* Línea naranja bajo el número de una hoja. */
    raya(c, el, t0, t1) {
      const q = r(el);
      const cs = getComputedStyle(el);
      const pb = getComputedStyle(el, "::before");
      const y = q.t + parseFloat(cs.paddingTop) + parseFloat(pb.height) + parseFloat(pb.paddingBottom);
      h.trazo(c, el, "::after", q.l + parseFloat(cs.paddingLeft), q.r - parseFloat(cs.paddingRight), y, t0, t1);
    },
    /* Resaltado de la fila del diagnóstico (una capa por celda; en celular, dos mitades de la fila). */
    resalta(c, fila, t0, t1) {
      const f = r(fila);
      const dur = t1 - t0;
      const clip = { clipPath: ["inset(0 100% 0 0)", "inset(0 0 0 0)"] };
      if (matchMedia("(max-width: 639.98px)").matches) {
        efimeras.push(crea(fila, "::before", clip, t0, t0 + dur / 2));
        efimeras.push(crea(fila, "::after", clip, t0 + dur / 2, t1));
      } else
        [...fila.children].forEach((celda) => {
          const q = r(celda);
          efimeras.push(crea(celda, "::after", clip, t0 + ((q.l - f.l) / f.w) * dur, t0 + ((q.r - f.l) / f.w) * dur));
        });
      h.punto(c, t0, f.l, f.cy);
      h.punto(c, t1, f.r, f.cy);
    },
  };
  def.secuencia(h, def);

  /* Cursores: un recorrido por cursor, con la misma línea de tiempo que lo demás. */
  const posEn = (pts, t) => {
    // Dónde está (y si se ve) un cursor en el instante t, según su recorrido: entre dos gestos lejanos en el tiempo sale y vuelve a entrar.
    if (t < pts[0][0] - SALIDA || t > pts[pts.length - 1][0] + SALIDA) return null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      if (!q) return [p[1], p[2]];
      if (t <= q[0]) {
        if (q[0] - p[0] > SALTO) return t <= p[0] + SALIDA ? [p[1], p[2]] : t >= q[0] - SALIDA ? [q[1], q[2]] : null;
        const k = q[0] === p[0] ? 1 : (t - p[0]) / (q[0] - p[0]);
        return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
      }
    }
    return null;
  };
  if (!rapido) {
    pistas.forEach((pts) => pts.sort((a, b) => a[0] - b[0]));
    // Si las etiquetas (o las flechas) de dos cursores se tocan, la del cursor de número mayor cambia de sitio mientras dure el roce:
    // 0 = junto a la flecha (abajo a la derecha), 1 = arriba, 2 = a la izquierda, 3 = arriba a la izquierda. Se decide cada 30 ms.
    const modo = pistas.map(() => []);
    if (generica) {
      const W = 82; // «Procesos» ≈ 78 px a 14 px de fuente; los demás son más cortos
      const flecha = (x, y) => [x - 1, y - 1, x + 17, y + 25];
      const rotulo = (x, y, m) => {
        const l = m >= 2 ? x - W - 3 : x + 15;
        const t = m % 2 ? y - 26 : y + 20;
        return [l, t, l + W, t + 24];
      };
      const choca = (a, b) => a[0] < b[2] + 5 && b[0] < a[2] + 5 && a[1] < b[3] + 5 && b[1] < a[3] + 5;
      for (let k = 0, t = 0; t <= D; k++, t += PASO_ET) {
        const pos = pistas.map((pts) => (pts.length ? posEn(pts, t) : null));
        for (let c = 0; c < 3; c++) {
          modo[c][k] = 0;
          if (!pos[c] || rotulos[c]) continue;
          let mejor = 99;
          for (const m of [0, 1, 2, 3]) {
            const lc = rotulo(pos[c][0], pos[c][1], m);
            let roces = 0;
            for (let o = 0; o < 3; o++) {
              if (o === c || !pos[o]) continue;
              if (choca(lc, flecha(pos[o][0], pos[o][1]))) roces++;
              if (o < c) {
                if (choca(lc, rotulo(pos[o][0], pos[o][1], modo[o][k]))) roces++;
                if (choca(flecha(pos[c][0], pos[c][1]), rotulo(pos[o][0], pos[o][1], modo[o][k]))) roces++;
              }
            }
            if (roces < mejor) {
              mejor = roces;
              modo[c][k] = m;
            }
            if (!roces) break;
          }
        }
      }
    }
    pistas.forEach((pts, c) => {
      if (!pts.length) return;
      const cur = api.crearCursor(c === 3 ? ROL_ARRASTRA : api.ROLES[c]);
      if (rotulos[c] === "arriba") cur.etiqueta.style.top = "-26px";
      capa.append(cur.el);
      const kf = [];
      const anchoEt = cur.etiqueta.offsetWidth;
      let ult = -Infinity;
      const mete = (t, x, y, o) => {
        const tt = Math.max(ult + 0.01, clamp(t, 0, D));
        ult = tt;
        kf.push({ offset: tt / D, transform: `translate(${(x - 1).toFixed(1)}px, ${(y - 1).toFixed(1)}px)`, opacity: o });
      };
      let prev = null;
      pts.forEach(([t, x, y]) => {
        if (!prev) {
          mete(0, x, y, 0);
          mete(t - SALIDA, x, y, 0);
          mete(t, x, y, 1);
        } else if (t - prev[0] > SALTO) {
          mete(prev[0] + SALIDA, prev[1], prev[2], 0);
          mete(t - SALIDA, x, y, 0);
          mete(t, x, y, 1);
        } else mete(t, x, y, 1);
        prev = [t, x, y];
      });
      // Al terminar se quedan quietos y visibles en su última posición hasta el final de la película (luego, LINGER); el de «arrastra» se va con su gesto.
      if (c === 3) mete(prev[0] + SALIDA, prev[1], prev[2], 0);
      mete(D, prev[1], prev[2], c === 3 ? 0 : 1);
      kf[kf.length - 1].offset = 1;
      // La etiqueta pasa a la izquierda de la flecha cuando se saldría de la sección por la derecha, y arriba de ella si se encima con otro cursor;
      // `dy` de cada punto la deja fija sobre (o bajo) el bloque que se escribe. Se muestrea cada 30 ms: el movimiento de la etiqueta sigue al del cursor.
      const kfEtiqueta = [];
      let antes = null;
      for (let k = 0, t = 0; t <= D + PASO_ET; k++, t += PASO_ET) {
        const tt = Math.min(t, D);
        const p = posEn(pts, tt) || [pts[0][1], pts[0][2]];
        let i = 0;
        while (i < pts.length - 1 && pts[i + 1][0] <= tt) i++;
        const dyBase = pts[i][3] ?? 0;
        const m = modo[c][k] || 0;
        const dx = m >= 2 || p[0] + 15 + anchoEt > caja.width - 6 ? -(anchoEt + 18) : 0; // a la izquierda si se saldría de la sección por la derecha
        const dy = dyBase || (m % 2 ? -46 : 0);
        const tr = `translate(${dx}px, ${dy.toFixed(1)}px)`;
        // Los cambios de lado son de un golpe (nunca se desliza la etiqueta por encima de otro cursor).
        if (antes && antes.tr !== tr && (antes.dx !== dx || antes.dy !== dy) && (m !== antes.m)) kfEtiqueta.push({ offset: Math.max(0, tt - 1) / D, transform: antes.tr });
        kfEtiqueta.push({ offset: Math.min(1, tt / D), transform: tr });
        antes = { tr, dx, dy, m };
        if (tt >= D) break;
      }
      cursoresAnim.push(cur.el.animate(kf, { duration: D, fill: "both", easing: "linear" }));
      cursoresAnim.push(cur.etiqueta.animate(kfEtiqueta, { duration: D, fill: "both", easing: "linear" }));
    });
  }
  const reloj = rapido ? null : capa.animate([{ opacity: 1 }, { opacity: 1 }], { duration: D });
  return {
    def,
    capa,
    visuales: generica ? [] : visuales,
    clones,
    reloj,
    quitar() {
      [...efimeras, ...cursoresAnim].forEach((a) => {
        try {
          a.cancel();
        } catch (e) {
          /* nada */
        }
      });
      capa.remove();
    },
    /* Fin natural: se va todo lo que dibujaba la escena (copias del texto, capas de líneas y bordes) y solo quedan los cursores, quietos. */
    soltar() {
      efimeras.forEach((a) => {
        try {
          a.cancel();
        } catch (e) {
          /* nada */
        }
      });
      [...capa.children].forEach((el) => !el.classList.contains("cursor") && el.remove());
    },
    desvanecer() {
      const a = capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SALIDA, fill: "forwards" });
      a.onfinish = () => this.quitar();
    },
    medidas: () => fantasmas,
  };
}

/* ---------------------------------------------------------------------------------------------
   Motor: detecta cuándo una escena está acomodada y la corre (una a la vez en toda la página)
   --------------------------------------------------------------------------------------------- */
function rectDe([a, b]) {
  const qa = a.getBoundingClientRect();
  const qb = b.getBoundingClientRect();
  return { top: qa.top, bottom: qb.bottom, h: qb.bottom - qa.top };
}

export function iniciarEscenas(api) {
  if (!html.classList.contains("js-escenas")) return null;
  const secs = SECCIONES.map((conf) => {
    const sec = document.querySelector(conf.sel);
    return sec ? { conf, sec, armadas: new Set(), visuales: [], clones: [], defs: [] } : null;
  }).filter(Boolean);
  if (!secs.length) return null;
  let viva = null; // { def, peli, t0 }
  let linger = null; // { peli, y, reloj }: los cursores de la última película, quietos un rato después de terminar
  let apagado = false;
  let reloj = 0;
  let relojLargo = 0;
  let reintento = 0;
  const token = { escena: true };
  const todas = () => secs.flatMap((S) => S.defs);
  const hecha = (def) => (def.banderas ? def.banderas.every((b) => def.S.armadas.has(b)) : def.listo);
  const algunaHecha = (def) => (def.banderas ? def.banderas.some((b) => def.S.armadas.has(b)) : def.listo || def.elementos.some((e) => e.classList.contains("esc-ok")));
  const arriba = arribaPx;
  const margenDe = (el) => parseFloat(getComputedStyle(el).scrollMarginTop) || 0;

  html.classList.add("escenas-activa"); // imán (CSS) y aviso a inicio.js: su respaldo de 4 s ya no corre

  /* El imán solo ACERCA: en cuanto la película de una escena arranca (o la escena queda armada), su ancla deja de atraer (esc-libre). Así una
     rueda de muescas cortas (~100 px) nunca queda atrapada: salir de una escena no cuesta nada y solo atraen las escenas que faltan por armar. */
  const llegadas = new Set(); // escenas cuyo ancla ya llegó a su sitio: el imán ya cumplió y suelta, aunque la rueda siga girando sin pausa
  const imanes = () =>
    todas().forEach((def) => {
      const an = def.ancla();
      if (an) an.classList.toggle("esc-libre", llegadas.has(def.id) || algunaHecha(def) || !!(viva && viva.def === def));
    });
  const armar = (def) => {
    const S = def.S;
    const todasDe = () => [...S.defs, ...(S.extras || [])];
    if (def.banderas) {
      def.banderas.forEach((b) => {
        S.armadas.add(b);
        S.sec.classList.add(`esc-${b}`);
      });
      S.sec.setAttribute("data-escenas", [...S.armadas].sort().join(","));
    } else {
      def.elementos.forEach((e) => e.classList.add("esc-ok"));
      def.listo = true;
      S.sec.setAttribute("data-escenas", todasDe().filter(hecha).map((d) => d.id).join(","));
    }
    if (S.defs.every(hecha)) {
      S.sec.classList.add("armada"); // el CSS de siempre deja de ocultar líneas y marcas: el estado final es el natural
      limpiarVisuales(S);
    }
    imanes();
  };
  function limpiarVisuales(S) {
    S.visuales.forEach((a) => {
      try {
        a.cancel();
      } catch (e) {
        /* nada */
      }
    });
    S.visuales.length = 0;
    S.clones.forEach((el) => el.remove());
    S.clones.length = 0;
  }
  const retener = (peli) => {
    const S = peli.def.S;
    peli.visuales.forEach((a) => {
      try {
        a.finish();
      } catch (e) {
        /* nada */
      }
      S.visuales.push(a);
    });
    S.clones.push(...peli.clones);
  };
  const avisa = (def, tipo, detail) => def.sec.dispatchEvent(new CustomEvent(tipo, { bubbles: true, detail: { id: def.id, sec: def.S.conf.clave, ...detail } }));

  /* Completa una escena al instante: líneas y marcas en su estado final, texto visible, sin cursores. */
  function completar(def) {
    if (hecha(def)) return;
    if (viva && viva.def === def) return terminar();
    if (def.banderas) retener(crearPelicula(api, def.sec, def, { rapido: true }));
    armar(def);
    avisa(def, "escena-fin", { ms: 0, natural: false, instantanea: true });
  }
  /* Retira los cursores que se quedaron quietos. "tiempo": se desvanecen; "scroll": también se desvanecen y el botón «Saltar» se va; "ya": se quitan al instante. */
  function quitarLinger(modo) {
    if (!linger) return;
    const { peli, reloj: r } = linger;
    linger = null;
    clearTimeout(r);
    if (modo === "ya") peli.quitar();
    else peli.desvanecer();
    if (modo === "scroll") api.saltarOcultar(0);
  }
  function terminar(natural = false) {
    if (!viva) return;
    const { def, peli, t0 } = viva;
    const ms = Math.round(performance.now() - t0);
    viva = null;
    clearTimeout(reloj);
    const queda = natural && !apagado && !api.estaApagado() && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sueltaOQuita = () => (queda ? peli.soltar() : peli.quitar());
    if (def.banderas) {
      retener(peli);
      sueltaOQuita();
      armar(def);
    } else {
      armar(def); // .esc-ok devuelve el aspecto real; la capa de dibujo se quita en el mismo cuadro (con linger, solo quedan los cursores)
      sueltaOQuita();
    }
    if (queda) linger = { peli, y: scrollY, reloj: setTimeout(() => quitarLinger("tiempo"), LINGER) };
    def.sec.removeAttribute("data-escena-en-curso");
    html.removeAttribute("data-escena-en-curso");
    avisa(def, "escena-fin", { ms, natural: ms >= def.dur - 60 });
    api.sesiones.delete(token);
    if (!api.sesiones.size) api.saltarOcultar(queda ? LINGER + SALIDA : 1500);
    siguiente();
  }
  function iniciar(def) {
    quitarLinger("ya"); // no se encima con los cursores nuevos
    if (viva) terminar();
    if (api.estaApagado() || apagado) return completar(def);
    if (algunaHecha(def)) return completar(def); // quedó a medias por un cambio de tamaño: se completa
    api.saltarMostrar();
    api.sesiones.add(token);
    const peli = crearPelicula(api, def.sec, def, { rapido: false });
    viva = { def, peli, t0: performance.now() };
    def.sec.setAttribute("data-escena-en-curso", def.id);
    html.setAttribute("data-escena-en-curso", def.id);
    imanes();
    peli.reloj.onfinish = () => viva && viva.peli === peli && terminar(true);
    avisa(def, "escena-inicio", {});
  }
  /* Carrusel de #trabajo: carrusel.js avisa que una tarjeta entra (botón o pista asentada). Si aún no está armada, se corre su película; el desplazamiento
     lo anima carrusel.js durante la misma película (detail.tomado). Se mide con la pista ya en su destino y se devuelve a su sitio en la misma tarea (sin pintar). */
  document.addEventListener("carrusel-tarjeta", (e) => {
    const det = e.detail;
    const S = secs.find((x) => x.conf.carrusel && x.sec.contains(det.li));
    const def = S && (S.extras || []).find((d) => d.li === det.li);
    if (!def || hecha(def) || (viva && viva.def === def)) return;
    if (apagado || api.estaApagado() || html.classList.contains("js-entrada") || [...api.sesiones].some((x) => x !== token) || visible(def.caja()) < 0.3) {
      completar(def);
      return;
    }
    def.det = det;
    const mover = Math.abs(det.hacia - det.desde) > 1;
    if (mover) det.pista.scrollLeft = det.hacia;
    iniciar(def);
    if (mover) det.pista.scrollLeft = det.desde;
    det.tomado = !!viva && viva.def === def;
  });
  // Foco dentro de una tarjeta que aún no se arma: se arma al instante (el foco en los botones o en la pista no cuenta: conservan su película).
  document.addEventListener("focusin", (e) => {
    const li = e.target.closest && e.target.closest(".carrusel__pista > li");
    if (!li) return;
    const S = secs.find((x) => x.conf.carrusel && x.sec.contains(li));
    (S?.extras || []).filter((d) => d.li === li).forEach(completar);
  });
  const visible = (rc) => {
    const t = arriba();
    const vp = innerHeight;
    const ocupa = Math.max(0, Math.min(rc.bottom, vp) - Math.max(rc.top, t));
    return ocupa / Math.max(1, Math.min(rc.h, vp - t));
  };

  /* Revisión: qué escenas quedaron arriba (se completan), cuál está acomodada (arranca) y si la que corre se fue de pantalla (se completa). */
  function revisar(fase) {
    if (apagado || api.estaApagado()) return;
    const t = arriba();
    const defs = todas();
    for (const def of defs) {
      if (hecha(def) && !(viva && viva.def === def)) continue;
      const rc = def.caja();
      if (rc.bottom <= t + 2) completar(def); // la pasó de largo: nada queda a medias
      else if (!llegadas.has(def.id)) {
        const an = def.ancla();
        if (an && an.getBoundingClientRect().top - (t + margenDe(an)) < -40) {
          llegadas.add(def.id); // la rebasaron (más de 40 px): el imán solo jala hacia adelante, nunca de regreso. Si se queda en su sitio, la suelta la película al arrancar
          imanes();
        }
      }
    }
    if (viva) {
      if (visible(viva.def.caja()) < 0.3) terminar(); // se fue de pantalla (hacia arriba o abajo)
      else return;
    }
    if (fase === "scroll") return;
    if (html.classList.contains("js-entrada")) return; // el hero no se interrumpe
    let mejor = null;
    let mejorD = Infinity;
    for (const def of defs) {
      if (hecha(def)) continue;
      const rc = def.caja();
      const ancla = def.ancla();
      const dist = ancla ? Math.abs(ancla.getBoundingClientRect().top - (t + margenDe(ancla))) : 0; // el imán la deja a scroll-padding-top + su scroll-margin-top
      const vis = visible(rc);
      const acomodada = dist <= 30 && vis >= 0.6;
      const casi = fase === "largo" && vis >= 0.5; // quieta y a medias a la vista (sin imán que la acomode): arranca igual, no se queda en sombra
      if ((acomodada || casi) && (acomodada ? dist : 1e6 - vis) < mejorD) {
        mejor = def;
        mejorD = acomodada ? dist : 1e6 - vis;
      }
    }
    // Al final de la página, lo que asoma a medias ya no puede acomodarse (no queda scroll para subirlo): se completa donde está, para que nada se quede en sombra.
    if (scrollY + innerHeight >= html.scrollHeight - 2)
      for (const def of defs) {
        if (def === mejor || hecha(def)) continue;
        const rc = def.caja();
        if (rc.bottom > t + 2 && rc.top < innerHeight && visible(rc) < 0.5) completar(def);
      }
    if (!mejor) return;
    // El motor viejo (el cierre) puede estar armando algo: no se encienden dos juegos de cursores a la vez; se reintenta.
    if ([...api.sesiones].some((x) => x !== token)) {
      clearTimeout(reintento);
      reintento = setTimeout(() => revisar(fase === "scroll" ? "quieto" : fase), 300);
      return;
    }
    iniciar(mejor);
  }
  function siguiente() {
    // Al terminar una escena puede haber otra ya acomodada o que quedó arriba: se revisa en el siguiente cuadro.
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
  }

  /* Composición de #sistemas: cada escena llena el espacio bajo la barra. Si su contenido es más bajo que la pantalla, el aire sobrante se reparte arriba y
     abajo con márgenes reales (variables CSS por CSSOM; las reglas están en home.css) y el imán deja la escena centrada con scroll-margin-top. Así no se asoma
     la sección siguiente cortada. En celular se mide cuántas etapas caben con el título (k) y el resto va con «Otros sistemas». */
  function componerSistemas(S) {
    const sec = S.sec;
    limpiarCompuesta(sec);
    const y = (el, borde) => el.getBoundingClientRect()[borde] + scrollY;
    const A = Math.min(innerHeight, html.clientHeight || innerHeight) - arriba(); // alto útil bajo la barra
    const h2 = $(sec, "h2");
    const h3 = $(sec, ".sistemas__titulo");
    const filas = $(sec, ".filas");
    const proceso = $(sec, ".proceso");
    const ets = etapas(sec);
    const padArr = y(h2, "top") - y(sec, "top");
    const padAbj = y(sec, "bottom") - y(filas, "bottom");
    const mProceso = parseFloat(getComputedStyle(proceso).marginBottom) || 0;
    const ancla = (el, m) => poner(el, "esc-ancla", { "--esc-m": m });
    let k = 6;
    if (esChico()) {
      // Mide cada corte posible y se queda con el que deja menos aire sobrante entre las dos escenas.
      let mejor = Infinity;
      for (let i = 1; i <= 6; i++) {
        const f1 = i === 6 ? y(proceso, "bottom") : y(ets[i - 1], "bottom");
        const alto1 = f1 - y(h2, "top");
        if (alto1 > A && i > 1) break;
        const i2 = i === 6 ? y(h3, "top") : y(ets[i], "top");
        const costo = Math.max(0, A - alto1) + Math.max(0, A - (y(filas, "bottom") - i2));
        if (costo < mejor) {
          mejor = costo;
          k = i;
        }
      }
    }
    plan.k = k;
    ets.forEach((li, i) => li.classList.toggle("esc-p2", k < 6 && i >= k));
    let T1;
    let B1;
    let T2;
    let B2;
    const fin1 = k === 6 ? y(proceso, "bottom") : y(ets[k - 1], "bottom");
    const ini2 = k === 6 ? y(h3, "top") : y(ets[k], "top");
    const e1 = Math.max(0, A - (fin1 - y(h2, "top")));
    const e2 = Math.max(0, A - (y(filas, "bottom") - ini2));
    if (k === 6) {
      T1 = Math.floor(e1 / 2);
      B1 = e1 - T1;
      T2 = Math.floor(e2 / 2);
      B2 = e2 - T2;
      poner(proceso, "esc-inf", { "--esc-inf": Math.max(mProceso, B1 + T2) });
      ancla(h3, T2);
    } else {
      // Entre las dos escenas solo hay el hueco normal entre etapas: la escena de arriba no deja asomar la de abajo.
      const g = y(ets[k], "top") - y(ets[k - 1], "bottom");
      B1 = Math.min(Math.floor(e1 / 2), Math.max(0, g - 6));
      T1 = e1 - B1;
      T2 = Math.min(Math.floor(e2 / 2), Math.max(0, g - B1 - 2));
      B2 = e2 - T2;
      ancla(ets[k], T2);
    }
    if (T1 > padArr) poner(h2, "esc-sup", { "--esc-sup": T1 - padArr });
    ancla(h2, T1);
    if (B2 > padAbj) poner(filas, "esc-inf", { "--esc-inf": B2 - padAbj });
    sec.classList.add("esc-compuesta");
    sec.dataset.escK = String(k);
    S.defs = escenasDe().map((d) => ({ ...d, S, sec, ancla: () => d.ancla(sec), caja: () => rectDe(d.tramo(sec)) }));
  }
  function componer(S) {
    if (S.conf.sistemas) componerSistemas(S);
    else componerGenerica(S);
    imanes();
  }
  const componerTodas = () => secs.forEach(componer);

  const cerca = () =>
    secs.some((S) => {
      const q = S.sec.getBoundingClientRect();
      return q.bottom > -innerHeight && q.top < innerHeight * 2;
    });
  const alScroll = () => {
    if (linger && Math.abs(scrollY - linger.y) > 2) quitarLinger("scroll");
    if (!viva && secs.every((S) => S.sec.classList.contains("armada"))) return;
    if (!cerca() && !viva) return;
    revisar("scroll");
    clearTimeout(reloj);
    clearTimeout(relojLargo);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
    relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
  };
  addEventListener("scroll", alScroll, { passive: true });
  addEventListener("scrollend", () => {
    clearTimeout(reloj);
    revisar("quieto");
  });
  addEventListener("hashchange", () => {
    clearTimeout(relojLargo);
    relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
  });
  // Foco de teclado dentro de una sección: toda ella armada al instante.
  secs.forEach((S) => S.sec.addEventListener("focusin", () => S.defs.forEach(completar), true));
  // Rotar o cambiar de tamaño: lo que corre se completa y los recorridos se recalculan al arrancar la siguiente.
  let ancho0 = innerWidth;
  let alto0 = innerHeight;
  addEventListener("resize", () => {
    if (innerWidth === ancho0 && Math.abs(innerHeight - alto0) < 150) return; // la barra de direcciones del celular no cuenta
    ancho0 = innerWidth;
    alto0 = innerHeight;
    quitarLinger("ya");
    if (viva) terminar();
    componerTodas();
    clearTimeout(relojLargo);
    relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
  });
  addEventListener("pageshow", (e) => e.persisted && viva && terminar());
  // El hero va primero: al terminar su entrada se revisa lo que ya está a la vista.
  if (html.classList.contains("js-entrada")) {
    const esperaHero = new MutationObserver(() => {
      if (html.classList.contains("js-entrada")) return;
      esperaHero.disconnect();
      reloj = setTimeout(() => revisar("quieto"), QUIETO);
      relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
    });
    esperaHero.observe(html, { attributes: true, attributeFilter: ["class"] });
  }
  // Primera revisión: al cargar con ancla (#sistemas) o con el scroll ya restaurado.
  const inicial = () => {
    componerTodas();
    document.fonts?.ready.then(() => !viva && !apagado && componerTodas());
    revisar("scroll");
    reloj = setTimeout(() => revisar("quieto"), 250);
    relojLargo = setTimeout(() => revisar("largo"), 700);
  };
  if (document.readyState === "complete") inicial();
  else addEventListener("load", inicial, { once: true });

  /* «Saltar» / Escape / reducir movimiento: la escena en curso se completa y se apaga todo (imán incluido) durante esta visita. */
  return function apagar() {
    if (apagado) return;
    quitarLinger("ya");
    if (viva) terminar();
    apagado = true;
    html.classList.remove("escenas-activa", "js-escenas");
    secs.forEach((S) => {
      if (S.conf.sistemas)
        [1, 2, 3].forEach((b) => {
          S.sec.classList.add(`esc-${b}`);
          S.armadas.add(b);
        });
      S.sec.classList.add("armada");
      limpiarVisuales(S);
    });
  };
}
