/*
 * escenas.js (#41): «De la cotización a la entrega, en un solo sistema» (#sistemas) como ESCENAS, sin librerías.
 *
 *  - Imán: el CSS (scroll-snap-type: y proximity, solo con la clase escenas-activa) acomoda cada escena al soltar el scroll. Aquí NO se mueve el scroll.
 *  - Arranque: la película de una escena solo arranca cuando la escena ya quedó acomodada (scrollend o quietud del scroll, y su ancla
 *    cerca de scroll-padding-top). Si se pasa de largo sin detenerse, se completa al instante; si se va hacia arriba, igual.
 *  - La película es una línea de tiempo FIJA (3.5 s en escritorio, 3 s en celular): no depende del scroll, sin colas ni esperas por pieza.
 *  - Los cursores arman TODO: títulos letra por letra, párrafos palabra por palabra, líneas, marcas y filas como en el resto del sitio.
 *  - El texto real nunca se toca: se oculta con opacity (CSS, solo bajo js-escenas) y la película lo «reescribe» en una capa de
 *    cursores aria-hidden con una copia idéntica (mismas medidas) cortada en letras/palabras. Al terminar la copia se quita y el original se muestra.
 *
 * Una escena es una definición: qué banderas arma (esc-1, esc-2, esc-3 en la sección), qué tramo ocupa y su secuencia (función de pistas).
 * Para sumar otra sección: otra lista de ESCENAS con su ancla, su tramo y su secuencia.
 * Todo vive en memoria; no se guarda nada entre cargas.
 */
const html = document.documentElement;
const esChico = () => matchMedia("(max-width: 767.98px)").matches; // el mismo corte que usa el sitio para las etapas
const esTableta = () => matchMedia("(min-width: 768px) and (max-width: 1099.98px)").matches; // etapas en 3 columnas x 2 filas
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const INICIO = 150; // ms: aire antes del primer gesto (el cursor entra con un fundido)
const SALIDA = 110; // ms: fundido del cursor al entrar y salir
const SALTO = 450; // ms: si un cursor espera más que esto entre dos gestos, sale y vuelve a entrar en vez de viajar
const QUIETO = 100; // ms de scroll quieto para dar por acomodada la escena
const QUIETO_LARGO = 450; // ms: sin acomodarse, si la mitad o más de la escena está a la vista
const SOMBRA = 0.18; // opacidad de la «sombra» del texto y las marcas de una escena pendiente (la misma de --esc-sombra en home.css)

/* Propiedades tipográficas que se copian a la capa de texto para que mida EXACTAMENTE lo mismo que el original. */
const PROPS = [
  "font-family", "font-size", "font-weight", "font-style", "font-stretch", "font-variation-settings", "font-feature-settings",
  "font-kerning", "font-variant-ligatures", "font-variant-numeric", "font-optical-sizing", "letter-spacing", "word-spacing", "line-height",
  "text-align", "text-transform", "text-wrap", "white-space", "hyphens", "word-break", "overflow-wrap", "color", "text-indent",
  "text-rendering", "padding-top", "padding-right", "padding-bottom", "padding-left",
];

/* ---------------------------------------------------------------------------------------------
   Definición de las escenas de #sistemas
   --------------------------------------------------------------------------------------------- */
const $ = (s, sel) => s.querySelector(sel);
const $$ = (s, sel) => [...s.querySelectorAll(sel)];
const etapas = (s) => $$(s, ".proceso__etapa");
const enPantalla = (el) => el.getBoundingClientRect().top < innerHeight - 16; // lo que queda bajo el borde de abajo no hace falta escribirlo: se entinta al terminar

/* Plan del corte en escenas. Escritorio y tableta (≥ 768 px): [título + entrada + seis etapas] y [lista].
   Celular: [título + entrada + etapas 1..k] y [etapas k+1..6 + «Otros sistemas»]; k sale de MEDIR (ver componer): el máximo que cabe bajo la barra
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
   Película: construye (y reproduce) la línea de tiempo de una escena
   --------------------------------------------------------------------------------------------- */
function crearPelicula(api, sec, def, { rapido }) {
  const chico = esChico();
  const D = def.dur;
  const caja = sec.getBoundingClientRect();
  const r = (el) => {
    const q = (el instanceof Element ? el : el).getBoundingClientRect();
    return { l: q.left - caja.left, r: q.right - caja.left, t: q.top - caja.top, b: q.bottom - caja.top, w: q.width, h: q.height, cx: q.left - caja.left + q.width / 2, cy: q.top - caja.top + q.height / 2 };
  };
  const capa = document.createElement("div");
  capa.className = "cursores-seccion";
  capa.setAttribute("aria-hidden", "true");
  if (!rapido) sec.append(capa); // en el documento desde el inicio: la copia del texto se mide ahí
  const visuales = []; // animaciones de líneas y marcas: se quedan (fill) hasta que la sección queda armada
  const efimeras = []; // letras, palabras y recorrido del cursor: se cancelan al terminar
  const clones = []; // copias de la línea de etapas que la «entintan»: se quedan hasta que la sección queda armada
  const pistas = [[], [], []]; // por cursor: [t, x, y, dy de la etiqueta | undefined]
  const rotulos = ["", "", ""]; // posición de la etiqueta del cursor
  const fantasmas = [];
  const crea = (el, pseudo, kf, t0, t1, easing = "linear") => {
    const a = el.animate(kf, { delay: t0, duration: Math.max(1, t1 - t0), fill: "both", easing, ...(pseudo ? { pseudoElement: pseudo } : {}) });
    return a;
  };

  /* Copia exacta del texto de un bloque (misma caja, misma tipografía) cortada en unidades; no toca el original. */
  function fantasma(el, modo) {
    const q = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const ov = document.createElement("div");
    ov.className = "esc-fantasma";
    PROPS.forEach((p) => ov.style.setProperty(p, cs.getPropertyValue(p)));
    ov.style.position = "absolute";
    ov.style.left = `${q.left - caja.left}px`;
    ov.style.top = `${q.top - caja.top}px`;
    ov.style.width = `${q.width}px`;
    ov.style.margin = "0";
    ov.style.boxSizing = "border-box";
    ov.style.pointerEvents = "none";
    const unidades = [];
    el.textContent.split(/(\s+)/).forEach((tr) => {
      if (!tr) return;
      if (/^\s+$/.test(tr)) return ov.append(document.createTextNode(" "));
      if (modo === "palabras") {
        const sp = document.createElement("span");
        sp.textContent = tr;
        ov.append(sp);
        unidades.push(sp);
      } else
        for (const ch of tr) {
          const sp = document.createElement("span");
          sp.textContent = ch;
          ov.append(sp);
          unidades.push(sp);
        }
    });
    capa.append(ov);
    const m = ov.getBoundingClientRect();
    if (Math.abs(m.height - q.height) > 1 || Math.abs(m.width - q.width) > 1 || !unidades.length) {
      ov.remove(); // no mide igual: se revela el bloque entero (nunca se arriesga el diseño)
      return null;
    }
    fantasmas.push(ov);
    return unidades;
  }

  const h = {
    sec,
    chico,
    D,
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
        const a = crea(el, null, { opacity: [SOMBRA, 1] }, t0, t1);
        efimeras.push(a);
        const q = r(el);
        h.punto(c, t0, q.l, q.cy);
        h.punto(c, t1, q.r, q.cy);
        return;
      }
      const n = us.length;
      us.forEach((u, i) => {
        const t = t0 + (i * (t1 - t0)) / n;
        efimeras.push(crea(u, null, { opacity: [0, 1] }, t, t + 40));
        const q = u.getBoundingClientRect();
        // La punta queda justo después de la unidad que acaba de aparecer, a la altura de su base.
        const y = q.bottom - caja.top - 3;
        // etq "bloque": la etiqueta queda fija sobre el bloque (lado libre), no encima del texto que se escribe
        pistas[c].push([t, q.right - caja.left + 1, y, etq === "bloque" ? r(el).t - 28 - (y + 19) : undefined]);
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
  };
  def.secuencia(h, def);

  /* Cursores: un recorrido por cursor, con la misma línea de tiempo que lo demás. */
  const cursores = [];
  if (!rapido) {
    pistas.forEach((pts, c) => {
      if (!pts.length) return;
      pts.sort((a, b) => a[0] - b[0]);
      const cur = api.crearCursor(api.ROLES[c]);
      if (rotulos[c] === "arriba") cur.etiqueta.style.top = "-26px";
      capa.append(cur.el);
      cursores.push(cur);
      const kf = [];
      const kfEtiqueta = []; // la etiqueta pasa a la izquierda de la flecha cuando se saldría de la sección por la derecha
      const anchoEt = cur.etiqueta.offsetWidth;
      let ult = -Infinity;
      const mete = (t, x, y, o, dy = 0) => {
        const tt = Math.max(ult + 0.01, clamp(t, 0, D));
        ult = tt;
        kf.push({ offset: tt / D, transform: `translate(${(x - 1).toFixed(1)}px, ${(y - 1).toFixed(1)}px)`, opacity: o });
        const dx = x + 15 + anchoEt > caja.width - 6 ? -(anchoEt + 18) : 0; // pasa a la izquierda de la flecha si se saldría de la sección
        kfEtiqueta.push({ offset: tt / D, transform: `translate(${dx}px, ${dy.toFixed(1)}px)` });
      };
      let prev = null;
      pts.forEach(([t, x, y, dy]) => {
        if (!prev) {
          mete(0, x, y, 0, dy);
          mete(t - SALIDA, x, y, 0, dy);
          mete(t, x, y, 1, dy);
        } else if (t - prev[0] > SALTO) {
          mete(prev[0] + SALIDA, prev[1], prev[2], 0, prev[3]);
          mete(t - SALIDA, x, y, 0, dy);
          mete(t, x, y, 1, dy);
        } else mete(t, x, y, 1, dy);
        prev = [t, x, y, dy];
      });
      mete(prev[0] + SALIDA, prev[1], prev[2], 0, prev[3]);
      mete(D, prev[1], prev[2], 0, prev[3]);
      kf[kf.length - 1].offset = 1;
      kfEtiqueta[kfEtiqueta.length - 1].offset = 1;
      efimeras.push(cur.el.animate(kf, { duration: D, fill: "both", easing: "linear" }));
      efimeras.push(cur.etiqueta.animate(kfEtiqueta, { duration: D, fill: "both", easing: "linear" }));
    });
  }
  const reloj = rapido ? null : capa.animate([{ opacity: 1 }, { opacity: 1 }], { duration: D });
  return {
    def,
    capa,
    visuales,
    clones,
    reloj,
    quitar() {
      efimeras.forEach((a) => {
        try {
          a.cancel();
        } catch (e) {
          /* nada */
        }
      });
      capa.remove();
    },
    medidas: () => fantasmas,
  };
}

/* ---------------------------------------------------------------------------------------------
   Motor: detecta cuándo una escena está acomodada y la corre
   --------------------------------------------------------------------------------------------- */
export function iniciarEscenas(api) {
  const sec = document.getElementById("sistemas");
  if (!sec || !html.classList.contains("js-escenas")) return null;
  const armadas = new Set(); // banderas ya armadas (una vez por carga; sin memoria entre cargas)
  const visualesGlobal = []; // animaciones de líneas/marcas que sostienen el estado final hasta que la sección queda armada
  const clonesGlobal = []; // copias de la línea de etapas (la «tinta») que van con esas animaciones
  let viva = null; // { def, peli, token }
  let apagado = false;
  let reloj = 0;
  let relojLargo = 0;
  const token = { escena: true };
  const lista = () => escenasDe();
  const hecha = (def) => def.banderas.every((b) => armadas.has(b));
  const algunaHecha = (def) => def.banderas.some((b) => armadas.has(b));
  const arriba = () => parseFloat(getComputedStyle(html).scrollPaddingTop) || 88;

  html.classList.add("escenas-activa"); // imán (CSS) y aviso a inicio.js: su respaldo de 4 s ya no corre

  /* El imán solo ACERCA: en cuanto la película de una escena arranca (o la escena queda armada), su ancla deja de atraer (esc-libre). Así una
     rueda de muescas cortas (~100 px) nunca queda atrapada: salir de una escena no cuesta nada y solo atraen las escenas que faltan por armar. */
  const llegadas = new Set(); // escenas cuyo ancla ya llegó a su sitio: el imán ya cumplió y suelta, aunque la rueda siga girando sin pausa
  const imanes = () => lista().forEach((def) => def.ancla(sec).classList.toggle("esc-libre", llegadas.has(def.id) || algunaHecha(def) || !!(viva && viva.def === def)));
  const armar = (def) => {
    def.banderas.forEach((b) => {
      armadas.add(b);
      sec.classList.add(`esc-${b}`);
    });
    sec.setAttribute("data-escenas", [...armadas].sort().join(","));
    if (armadas.size >= 3) {
      sec.classList.add("armada"); // el CSS de siempre deja de ocultar líneas y marcas: el estado final es el natural
      limpiarVisuales();
    }
    imanes();
  };
  function limpiarVisuales() {
    visualesGlobal.forEach((a) => {
      try {
        a.cancel();
      } catch (e) {
        /* nada */
      }
    });
    visualesGlobal.length = 0;
    clonesGlobal.forEach((el) => el.remove());
    clonesGlobal.length = 0;
  }

  const retener = (peli) => {
    peli.visuales.forEach((a) => {
      try {
        a.finish();
      } catch (e) {
        /* nada */
      }
      visualesGlobal.push(a);
    });
    clonesGlobal.push(...peli.clones);
  };

  /* Completa una escena al instante: líneas y marcas en su estado final, texto visible, sin cursores. */
  function completar(def) {
    if (hecha(def)) return;
    if (viva && viva.def === def) return terminar();
    const peli = crearPelicula(api, sec, def, { rapido: true });
    retener(peli);
    armar(def);
    sec.dispatchEvent(new CustomEvent("escena-fin", { detail: { id: def.id, ms: 0, natural: false, instantanea: true } }));
  }
  function terminar() {
    if (!viva) return;
    const { def, peli, t0 } = viva;
    const ms = Math.round(performance.now() - t0);
    viva = null;
    clearTimeout(reloj);
    retener(peli);
    peli.quitar();
    armar(def);
    sec.removeAttribute("data-escena-en-curso");
    sec.dispatchEvent(new CustomEvent("escena-fin", { detail: { id: def.id, ms, natural: ms >= def.dur - 60 } }));
    api.sesiones.delete(token);
    if (!api.sesiones.size) api.saltarOcultar(1500);
    siguiente();
  }
  function iniciar(def) {
    if (viva) terminar();
    if (api.estaApagado() || apagado) return completar(def);
    if (algunaHecha(def)) return completar(def); // quedó a medias por un cambio de tamaño: se completa
    api.saltarMostrar();
    api.sesiones.add(token);
    const peli = crearPelicula(api, sec, def, { rapido: false });
    viva = { def, peli, t0: performance.now() };
    sec.setAttribute("data-escena-en-curso", def.id);
    imanes();
    peli.reloj.onfinish = () => viva && viva.peli === peli && terminar();
    sec.dispatchEvent(new CustomEvent("escena-inicio", { detail: { id: def.id } }));
  }
  const rect = (def) => {
    const [a, b] = def.tramo(sec);
    const qa = a.getBoundingClientRect();
    const qb = b.getBoundingClientRect();
    return { top: qa.top, bottom: qb.bottom, h: qb.bottom - qa.top };
  };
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
    const defs = lista();
    for (const def of defs) {
      if (hecha(def) && !(viva && viva.def === def)) continue;
      const rc = rect(def);
      if (rc.bottom <= t + 2) completar(def); // la pasó de largo: nada queda a medias
      else if (!llegadas.has(def.id)) {
        const an = def.ancla(sec);
        if (an.getBoundingClientRect().top - (t + (parseFloat(getComputedStyle(an).scrollMarginTop) || 0)) < -40) {
          llegadas.add(def.id); // la rebasaron (más de 40 px): el imán solo jala hacia adelante, nunca de regreso. Si se queda en su sitio, la suelta la película al arrancar
          imanes();
        }
      }
    }
    if (viva) {
      if (visible(rect(viva.def)) < 0.3) terminar(); // se fue de pantalla (hacia arriba o abajo)
      else return;
    }
    if (fase === "scroll") return;
    if (html.classList.contains("js-entrada")) return; // el hero no se interrumpe
    let mejor = null;
    let mejorD = Infinity;
    for (const def of defs) {
      if (hecha(def)) continue;
      const rc = rect(def);
      const ancla = def.ancla(sec);
      const anc = ancla.getBoundingClientRect().top;
      const dist = Math.abs(anc - (t + (parseFloat(getComputedStyle(ancla).scrollMarginTop) || 0))); // el imán la deja a scroll-padding-top + su scroll-margin-top
      const vis = visible(rc);
      const acomodada = dist <= 30 && vis >= 0.6;
      const casi = fase === "largo" && vis >= 0.5; // quieta y a medias a la vista (sin imán que la acomode): arranca igual, no se queda en sombra
      if ((acomodada || casi) && (acomodada ? dist : 1e6 - vis) < mejorD) {
        mejor = def;
        mejorD = acomodada ? dist : 1e6 - vis;
      }
    }
    if (mejor) iniciar(mejor);
  }
  function siguiente() {
    // Al terminar una escena puede haber otra ya acomodada o que quedó arriba: se revisa en el siguiente cuadro.
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
  }


  /* Composición: cada escena llena el espacio bajo la barra. Si su contenido es más bajo que la pantalla, el aire sobrante se reparte arriba y abajo
     con márgenes reales (variables CSS por CSSOM; las reglas están en home.css) y el imán deja la escena centrada con scroll-margin-top. Así no se asoma
     la sección siguiente cortada. En celular se mide cuántas etapas caben con el título (k) y el resto va con «Otros sistemas».
     Corre al cargar, al terminar de cargar las fuentes y al cambiar de tamaño; nunca mientras una película corre. */
  const MARCAS = ["--esc-sup", "--esc-inf", "--esc-m"];
  function componer() {
    $$(sec, ".esc-ancla, .esc-sup, .esc-inf, .esc-p2").forEach((el) => {
      el.classList.remove("esc-ancla", "esc-libre", "esc-sup", "esc-inf", "esc-p2");
      MARCAS.forEach((v) => el.style.removeProperty(v));
    });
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
    const poner = (el, cls, vars) => {
      if (cls) el.classList.add(cls);
      Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, `${Math.max(0, Math.round(v))}px`));
    };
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
    imanes();
  }

  const cerca = () => {
    const q = sec.getBoundingClientRect();
    return q.bottom > -innerHeight && q.top < innerHeight * 2;
  };
  const alScroll = () => {
    if (armadas.size >= 3 && !viva) return;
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
  // Foco de teclado dentro de la sección: todo armado al instante.
  sec.addEventListener("focusin", () => lista().forEach(completar), true);
  // Rotar o cambiar de tamaño: lo que corre se completa y los recorridos se recalculan al arrancar la siguiente.
  let ancho0 = innerWidth;
  let alto0 = innerHeight;
  addEventListener("resize", () => {
    if (innerWidth === ancho0 && Math.abs(innerHeight - alto0) < 150) return; // la barra de direcciones del celular no cuenta
    ancho0 = innerWidth;
    alto0 = innerHeight;
    if (viva) terminar();
    componer();
    clearTimeout(relojLargo);
    relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
  });
  addEventListener("pageshow", (e) => e.persisted && viva && terminar());
  // Primera revisión: al cargar con ancla (#sistemas) o con el scroll ya restaurado.
  const inicial = () => {
    componer();
    document.fonts?.ready.then(() => !viva && !apagado && componer());
    revisar("scroll");
    reloj = setTimeout(() => revisar("quieto"), 250);
    relojLargo = setTimeout(() => revisar("largo"), 700);
  };
  if (document.readyState === "complete") inicial();
  else addEventListener("load", inicial, { once: true });

  /* «Saltar» / Escape / reducir movimiento: la escena en curso se completa y se apaga todo (imán incluido) durante esta visita. */
  return function apagar() {
    if (apagado) return;
    if (viva) terminar();
    apagado = true;
    html.classList.remove("escenas-activa", "js-escenas");
    [1, 2, 3].forEach((b) => sec.classList.add(`esc-${b}`));
    armadas.add(1).add(2).add(3);
    sec.classList.add("armada");
    limpiarVisuales();
  };
}
