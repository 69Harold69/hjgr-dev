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

const INICIO = 120; // ms: aire antes del primer gesto (el cursor entra con un fundido)
const SALIDA = 110; // ms: fundido del cursor al entrar y salir
const SALTO = 380; // ms: si un cursor espera más que esto entre dos gestos, sale y vuelve a entrar en vez de viajar
const QUIETO = 140; // ms de scroll quieto para dar por acomodada la escena
const QUIETO_LARGO = 450; // ms: sin imán que acomode, si lo más de la escena está a la vista
const MAX_CURSORES = (chico) => (chico ? 2 : 3);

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

const ESCENAS = {
  // Escritorio y tableta (≥ 768 px): título + entrada + las seis etapas; luego la lista
  escritorio: [
    {
      id: "etapas",
      banderas: [1, 2],
      ancla: (s) => $(s, "h2"),
      tramo: (s) => [$(s, "h2"), $(s, ".proceso")],
      dur: 3500,
      secuencia: secuenciaEtapas,
    },
    {
      id: "lista",
      banderas: [3],
      ancla: (s) => $(s, ".sistemas__titulo"),
      tramo: (s) => [$(s, ".sistemas__titulo"), $(s, ".filas")],
      dur: 3500,
      secuencia: secuenciaLista,
    },
  ],
  // Celular (≤ 767.98 px): título + entrada + etapas 1-3; etapas 4-6; la lista
  celular: [
    {
      id: "etapas-1-3",
      banderas: [1],
      ancla: (s) => $(s, "h2"),
      tramo: (s) => [$(s, "h2"), etapas(s)[2]],
      dur: 3000,
      secuencia: secuenciaEtapas,
      desde: 0,
      hasta: 3,
      conTitulo: true,
    },
    {
      id: "etapas-4-6",
      banderas: [2],
      ancla: (s) => etapas(s)[3],
      tramo: (s) => [etapas(s)[3], etapas(s)[5]],
      dur: 3000,
      secuencia: secuenciaEtapas,
      desde: 3,
      hasta: 6,
      conTitulo: false,
    },
    {
      id: "lista",
      banderas: [3],
      ancla: (s) => $(s, ".sistemas__titulo"),
      tramo: (s) => [$(s, ".sistemas__titulo"), $(s, ".filas")],
      dur: 3000,
      secuencia: secuenciaLista,
    },
  ],
};

/* Etapas. Escritorio: título (c0, letras) -> entrada (c1, palabras) -> línea (c2) que enciende cada marca y, detrás de ella, c0 y c1 se turnan
   para escribir nombre (letras) y descripción (palabras) de cada etapa. Celular: lo mismo con 2 cursores (c0 la línea, c1 los textos), en dos escenas. */
function secuenciaEtapas(h, def) {
  const { chico, D } = h;
  const lis = etapas(h.sec).slice(def.desde ?? 0, def.hasta ?? 6);
  const todas = etapas(h.sec);
  const marcas = lis.map((li) => $(li, ".proceso__marca"));
  const raya = $(h.sec, ".proceso__linea");
  // La línea está escalada a 0 mientras se arma: su caja real sale de offsetTop/Left (que ignoran transform), no de getBoundingClientRect.
  const P = h.r($(h.sec, ".proceso"));
  const L = { l: P.l + raya.offsetLeft, t: P.t + raya.offsetTop, w: raya.offsetWidth, h: raya.offsetHeight };
  L.cx = L.l + L.w / 2;
  L.cy = L.t + L.h / 2;
  const vertical = chico;
  const tableta = !chico && esTableta();
  const conTitulo = def.conTitulo ?? true;
  // Tiempos (ms desde el inicio de la escena)
  let tMarca; // instante en que el cursor de la línea llega a la marca j de ESTA escena
  if (chico) {
    if (conTitulo) {
      h.letras(0, $(h.sec, "h2"), 120, 800);
      h.palabras(1, $(h.sec, ".seccion__intro"), 700, 1350);
      tMarca = (j) => 1330 + j * 480;
    } else tMarca = (j) => 250 + j * 950;
  } else {
    h.letras(0, $(h.sec, "h2"), 120, 800);
    h.palabras(1, $(h.sec, ".seccion__intro"), 650, 1300);
    tMarca = (j) => 1250 + j * 320;
  }
  const cLinea = chico ? 0 : 2;
  const nombreMs = chico ? 140 : 150;
  const msPalabra = 26;
  // Línea: progreso 0..1 de la línea en cada marca
  const q = marcas.map(h.r);
  const pos = (m) => (vertical ? m.cy : m.cx);
  const origen = vertical ? L.t : L.l;
  const largo = vertical ? L.h : L.w;
  const f = q.map((m, j) => (tableta ? j / (q.length - 1) : clamp((pos(m) - origen) / largo, 0, 1))); // tableta: dos filas bajo una sola escala, el avance va por marca
  const eje = vertical ? "scaleY" : "scaleX";
  const lineaX = L.cx;
  const lineaY = L.cy;
  // Cursor de la línea
  const punto = (m) => (vertical ? [lineaX, m.cy] : [m.cx, L.t + 0.5]);
  const kf = []; // [t, progreso]
  let tFin;
  if (vertical) {
    const sigue = todas[def.hasta ?? 6];
    const alto = (def.hasta ?? 6) < 6 ? (h.r(lis[lis.length - 1]).b + h.r(sigue).t) / 2 : q[q.length - 1].cy; // hasta la mitad del hueco con la etapa que sigue
    const fFin = clamp((alto - origen) / largo, 0, 1);
    if (def.desde) {
      const aPrev = h.r(todas[def.desde - 1]);
      const yIni = (aPrev.b + h.r(lis[0]).t) / 2;
      const fIni = clamp((yIni - origen) / largo, 0, 1);
      kf.push([INICIO, fIni]);
      h.punto(cLinea, INICIO, lineaX, yIni);
    } else kf.push([tMarca(0) - 40, 0]);
    q.forEach((m, j) => {
      kf.push([tMarca(j), f[j]]);
      h.punto(cLinea, tMarca(j), lineaX, m.cy);
    });
    tFin = tMarca(q.length - 1) + 380;
    kf.push([tFin, fFin]);
    h.punto(cLinea, tFin, lineaX, alto);
    if (!def.hasta || def.hasta >= 6) kf.push([tFin + 1, 1]);
  } else {
    kf.push([tMarca(0) - 40, 0]);
    q.forEach((m, j) => {
      kf.push([tMarca(j), f[j]]);
      const [x, y] = punto(m);
      h.punto(cLinea, tMarca(j), x, y);
    });
    tFin = tMarca(q.length - 1);
    kf.push([tFin + 1, 1]);
    h.etiqueta(cLinea, "arriba"); // la etiqueta no pasa sobre el nombre de la etapa
  }
  if (chico) h.etiqueta(cLinea, "oculta");
  h.recorrido(raya, null, kf, eje);
  // Marcas y textos de cada etapa
  lis.forEach((li, j) => {
    const t = tMarca(j);
    h.aparece(marcas[j], t - 20, 120);
    const cTexto = chico ? 1 : j % 2; // escritorio: c0 y c1 se turnan; celular: c1
    const nombre = $(li, ".nombre");
    const desc = $(li, "p:not(.nombre)");
    const t0 = t + 40;
    h.letras(cTexto, nombre, t0, t0 + nombreMs);
    const nPal = desc.textContent.trim().split(/\s+/).length;
    h.palabras(cTexto, desc, t0 + nombreMs + 20, t0 + nombreMs + 20 + nPal * msPalabra);
  });
}

/* Lista de «Otros sistemas»: título (c0, letras); cada fila: su línea y su nombre (letras), y su descripción (palabras) con otro cursor. */
function secuenciaLista(h, def) {
  const { chico } = h;
  const filas = $$(h.sec, ".filas .fila");
  h.letras(0, $(h.sec, ".sistemas__titulo"), 120, chico ? 700 : 800);
  const T0 = chico ? 560 : 640;
  const paso = chico ? 440 : 510;
  const cLinea = 1;
  const cDesc = chico ? 0 : 2;
  filas.forEach((fila, i) => {
    const T = T0 + i * paso;
    const q = h.r(fila);
    h.trazo(cLinea, fila, "::before", q.l, q.r, q.t, T, T + (chico ? 110 : 150));
    h.letras(cLinea, $(fila, ".fila__etiqueta"), T + (chico ? 100 : 130), T + (chico ? 250 : 330));
    const d = $(fila, ".fila__valor");
    const n = d.textContent.trim().split(/\s+/).length;
    const ini = T + (chico ? 180 : 200);
    h.palabras(cDesc, d, ini, ini + Math.min(chico ? 260 : 280, n * 28));
    if (i === filas.length - 1) {
      const T2 = ini + (chico ? 20 : 40);
      h.trazo(cLinea, fila, "::after", q.l, q.r, q.b, Math.max(T2, T + (chico ? 250 : 330)) + 10, Math.max(T2, T + (chico ? 250 : 330)) + (chico ? 130 : 150));
    }
  });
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
  const pistas = [[], [], []]; // por cursor: [t, x, y]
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
    texto(modo, c, el, t0, t1) {
      if (rapido) return;
      const us = fantasma(el, modo);
      if (!us) {
        const a = crea(el, null, { opacity: [0, 1] }, t0, t1);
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
        pistas[c].push([t, q.right - caja.left + 1, q.bottom - caja.top - 3]);
      });
    },
    letras(c, el, t0, t1) {
      h.texto("letras", c, el, t0, t1);
    },
    palabras(c, el, t0, t1) {
      h.texto("palabras", c, el, t0, t1);
    },
    /* Línea (pseudo-elemento) que crece de x0 a x1 con el cursor en la punta. */
    trazo(c, el, pseudo, x0, x1, y, t0, t1) {
      visuales.push(crea(el, pseudo, { transform: ["scaleX(0)", "scaleX(1)"] }, t0, t1));
      h.punto(c, t0, x0, y);
      h.punto(c, t1, x1, y);
    },
    /* Un elemento que crece/escala a lo largo de varios instantes [t, progreso] (la línea de las etapas). */
    recorrido(el, pseudo, kf, eje) {
      const t0 = kf[0][0];
      const t1 = kf[kf.length - 1][0];
      const dur = Math.max(1, t1 - t0);
      let ult = -1;
      const frames = kf.map(([t, p]) => {
        const off = Math.max(ult + 1e-6, clamp((t - t0) / dur, 0, 1));
        ult = off;
        return { offset: off, transform: `${eje}(${p})` };
      });
      visuales.push(el.animate(frames, { delay: t0, duration: dur, fill: "both", easing: "linear", ...(pseudo ? { pseudoElement: pseudo } : {}) }));
    },
    aparece(el, t, dur) {
      visuales.push(crea(el, null, { opacity: [0, 1] }, Math.max(0, t), Math.max(0, t) + dur));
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
      if (rotulos[c] === "oculta") cur.etiqueta.style.opacity = "0";
      capa.append(cur.el);
      cursores.push(cur);
      const kf = [];
      const kfEtiqueta = []; // la etiqueta pasa a la izquierda de la flecha cuando se saldría de la sección por la derecha
      const anchoEt = cur.etiqueta.offsetWidth;
      let ult = -Infinity;
      const mete = (t, x, y, o) => {
        const tt = Math.max(ult + 0.01, clamp(t, 0, D));
        ult = tt;
        kf.push({ offset: tt / D, transform: `translate(${(x - 1).toFixed(1)}px, ${(y - 1).toFixed(1)}px)`, opacity: o });
        kfEtiqueta.push({ offset: tt / D, transform: x + 15 + anchoEt > caja.width - 6 ? `translateX(${-(anchoEt + 18)}px)` : "translateX(0px)" });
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
      mete(prev[0] + SALIDA, prev[1], prev[2], 0);
      mete(D, prev[1], prev[2], 0);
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
  let viva = null; // { def, peli, token }
  let apagado = false;
  let reloj = 0;
  let relojLargo = 0;
  const token = { escena: true };
  const lista = () => (esChico() ? ESCENAS.celular : ESCENAS.escritorio);
  const hecha = (def) => def.banderas.every((b) => armadas.has(b));
  const algunaHecha = (def) => def.banderas.some((b) => armadas.has(b));
  const arriba = () => parseFloat(getComputedStyle(html).scrollPaddingTop) || 88;

  html.classList.add("escenas-activa"); // imán (CSS) y aviso a inicio.js: su respaldo de 4 s ya no corre

  const armar = (def) => {
    def.banderas.forEach((b) => {
      armadas.add(b);
      sec.classList.add(`esc-${b}`);
    });
    sec.setAttribute("data-escenas", [...armadas].sort().join(","));
    if (armadas.size >= 3) {
      sec.classList.add("armada"); // el CSS de siempre deja de ocultar líneas y marcas: el estado final es el natural
      visualesGlobal.forEach((a) => {
        try {
          a.cancel();
        } catch (e) {
          /* nada */
        }
      });
      visualesGlobal.length = 0;
    }
  };

  const retener = (peli) => {
    peli.visuales.forEach((a) => {
      try {
        a.finish();
      } catch (e) {
        /* nada */
      }
      visualesGlobal.push(a);
    });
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
      const anc = def.ancla(sec).getBoundingClientRect().top;
      const dist = Math.abs(anc - t);
      const vis = visible(rc);
      const acomodada = dist <= 30 && vis >= 0.6;
      const casi = fase === "largo" && vis >= 0.75 && anc >= t - 0.25 * rc.h && anc <= t + 0.5 * (innerHeight - t);
      if ((acomodada || casi) && dist < mejorD) {
        mejor = def;
        mejorD = dist;
      }
    }
    if (mejor) iniciar(mejor);
  }
  function siguiente() {
    // Al terminar una escena puede haber otra ya acomodada o que quedó arriba: se revisa en el siguiente cuadro.
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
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
    clearTimeout(relojLargo);
    relojLargo = setTimeout(() => revisar("largo"), QUIETO_LARGO);
    clearTimeout(reloj);
    reloj = setTimeout(() => revisar("quieto"), QUIETO);
  });
  addEventListener("pageshow", (e) => e.persisted && viva && terminar());
  // Primera revisión: al cargar con ancla (#sistemas) o con el scroll ya restaurado.
  const inicial = () => {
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
    visualesGlobal.forEach((a) => {
      try {
        a.cancel();
      } catch (e) {
        /* nada */
      }
    });
  };
}
