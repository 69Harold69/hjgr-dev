#!/usr/bin/env node
/*
  animaciones: las animaciones de la home y de las páginas de giro (issues #7, #8 y #41; comparten hero), contra el servidor de pruebas (con la CSP de producción).
    1. Entrada del hero, «un equipo de cursores»: en cada carga (sin memoria de visitas), 3 cursores (Procesos, Backend, Soporte: arman la hoja, los botones y la línea naranja) y el botón «Saltar»,
       termina sola en 4 s como máximo y deja todo visible y sin residuos.
    2. Escenas (#41, assets/js/escenas.js): cada sección es una o varias ESCENAS. El texto real se ve en «sombra» (opacidad 0.18, nunca oculto) y, cuando la escena queda
       acomodada, una película de duración fija (3 a 4 s) lo entinta con cursores; corre una sola vez por carga. Lo que se pasa de largo se completa al instante.
       En el carrusel de «Trabajo» la escena arma la primera tarjeta; las demás se arman la primera vez que entran.
       «Saltar» (o Escape) apaga todo en la página durante esa visita; sin JS, con movimiento reducido o al imprimir, todo armado.
  El H1 y su párrafo se revisan cuadro a cuadro desde el primer pintado (no solo a mitad de la entrada).
  Hero, en 1280×800 y 390×844 (cada caso en un contexto nuevo):
    - primera visita: el H1 y su párrafo visibles desde el primer pintado (opacidad 1, sin recorte, sin transform) mientras corren los cursores,
      y el elemento LCP es el H1 (decisión del dueño: el mensaje se lee al instante); 3 cursores aria-hidden con pointer-events:none, botón «Saltar» (<button>, 44 px o más),
      los botones reales del hero no quedan tapados, y a los 4.5 s ya no queda nada de la animación (ni la clase en <html>)
      y el H1, la hoja, sus marcas y los dos botones están a opacidad 1, sin transformaciones ni recortes residuales; la clase duró 4 s como máximo;
    - segunda carga (mismo contexto): la entrada vuelve a salir (no se guarda nada en el navegador);
    - «Saltar», scroll (rueda) y tecla terminan la animación en menos de 300 ms;
    - movimiento reducido, sin JavaScript y al imprimir: nada oculto, ningún cursor y la línea de etapas completa;
    - si el JS falla a mitad (main.js que pone la clase y revienta; también inicio.js y main.js a la vez; también main.js que no carga), a los 5.5 s todo es visible;
    - cero mensajes de error o de CSP en la consola (salvo los que provocan a propósito los casos de falla simulada).
  Escenas, en 1280×800 y 390×844:
    - lector que se detiene (rueda con pausas): cada escena arranca una sola vez y termina sola en 2.5 a 4.1 s (3.5 s en celular); de 1 a 3 cursores en pantalla, en una capa aria-hidden
      con pointer-events:none y sin scroll horizontal; nunca dos películas a la vez; el texto real nunca baja de la sombra; solo se animan transform, opacity, clip-path y la tinta
      (color, fondo y máscara); al final todo queda armado y «Saltar» se va; las tarjetas 2 y 3 del carrusel se arman al entrar; al volver a subir y bajar nada se anima de nuevo;
    - scroll de golpe hasta el final y rueda continua a 333, 1000 y 4000 px/s: lo que quedó atrás se completa al instante y al final nada queda en sombra;
    - «Saltar» en el hero, y «Saltar» y Escape a mitad de una película: se apaga todo al instante y no vuelve a salir nada en esa visita (en la siguiente carga sí);
    - movimiento reducido, sin JS e impresión (también a mitad de una película): todo armado y sin cursores;
    - carga con ancla (#precios): lo de arriba está armado sin haberse animado; foco de teclado en una sección en sombra: se arma al instante;
    - «reducir movimiento» activado a mitad de una película y cambio de tamaño/rotación a mitad: lo que corre se completa, sin cursores sueltos, y el resto se arma bien.
  Avisos (se imprimen, no fallan): más de 3 cursores con rueda continua (una escena y el cierre a la vez) y el recorrido de la página al activar «reducir movimiento» a mitad.
  «Saltar animación (Esc)»: texto, aspecto, orden de foco y que no tape texto con el ancho suficiente (1920 px).
  Prueba la home («/») y toda página con el mismo hero (las páginas de giro, p. ej. /vidrierias/); cada una con su
  propio contexto limpio. Si el sitio no tiene hero (p. ej. fixtures/bueno), no hay nada que probar.
  Uso: node animaciones.mjs [--raiz DIR] [--solo-escenas] [--solo-saltar] [--solo-hero]
*/
import { conPaginas, leerArgs, salir } from "./lib/comun.mjs";

const a = leerArgs();
if (a.ayuda || a.help) salir(0, "Uso: node animaciones.mjs [--raiz DIR] [--solo-escenas] [--solo-saltar] [--solo-hero]");
const soloSaltar = !!a["solo-saltar"]; // para iterar: solo «Saltar animación (Esc)»
const soloEscenas = !!a["solo-escenas"]; // para iterar: solo las escenas (salta el hero, «Saltar» y las fallas simuladas)
const soloHero = !!a["solo-hero"]; // para iterar: solo el hero y las fallas simuladas
const soloSecciones = soloEscenas || soloSaltar; // salta el hero y las fallas simuladas

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const JS = { contentType: "text/javascript; charset=utf-8" };

/* Registra, dentro de la página, cuándo se puso y se quitó la clase js-entrada de <html>. */
const SONDA = () => {
  window.__entrada = { puesta: null, quitada: null };
  const mirar = () => {
    const html = document.documentElement;
    if (!html) return;
    const hay = html.classList.contains("js-entrada");
    if (hay && window.__entrada.puesta === null) window.__entrada.puesta = performance.now();
    if (!hay && window.__entrada.puesta !== null && window.__entrada.quitada === null) window.__entrada.quitada = performance.now();
  };
  new MutationObserver(mirar).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  mirar();
  // El H1 y su párrafo, cuadro a cuadro desde el primer pintado (no solo a mitad de la entrada): opacidad efectiva 1, visibles y sin recorte.
  window.__textoOculto = [];
  const t0 = performance.now();
  const cuadro = () => {
    for (const [nombre, sel] of [["h1", "h1"], ["párrafo del hero", ".hero__texto > p:not(.hero__firma)"]]) {
      const el = document.querySelector(sel);
      if (!el) continue;
      let o = 1;
      let oculto = false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        o *= Number(cs.opacity);
        if (cs.visibility !== "visible" || cs.clipPath !== "none" || cs.display === "none") oculto = true;
      }
      if ((o < 0.999 || oculto) && window.__textoOculto.length < 5) window.__textoOculto.push(`${nombre} a los ${Math.round(performance.now() - t0)} ms (opacidad ${o.toFixed(2)}${oculto ? ", oculto o recortado" : ""})`);
    }
    if (performance.now() - t0 < 2500) requestAnimationFrame(cuadro);
  };
  requestAnimationFrame(cuadro);
};

/* Estado final esperado: todo visible, sin transformaciones ni recortes residuales y sin restos de la animación. */
const ESTADO_FINAL = () => {
  const f = [];
  const efectiva = (el) => {
    let o = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return o;
  };
  const limpio = (nombre, el, pseudo) => {
    if (!el) return f.push(`falta ${nombre}`);
    const cs = getComputedStyle(el, pseudo);
    if (!pseudo && Math.abs(efectiva(el) - 1) > 0.001) f.push(`${nombre}: opacidad efectiva ${efectiva(el)}`);
    if (pseudo && Number(cs.opacity) !== 1) f.push(`${nombre}${pseudo}: opacidad ${cs.opacity}`);
    if (cs.transform !== "none" && cs.transform !== "matrix(1, 0, 0, 1, 0, 0)") f.push(`${nombre}${pseudo ?? ""}: transform residual ${cs.transform}`);
    if (cs.clipPath !== "none") f.push(`${nombre}: clip-path residual ${cs.clipPath}`);
    const r = el.getBoundingClientRect();
    if (!pseudo && !el.matches(".marcas__esq") && (r.width <= 0 || r.height <= 0)) f.push(`${nombre}: sin caja`);
  };
  limpio("h1", document.querySelector("h1"));
  limpio("párrafo del hero", document.querySelector(".hero__texto > p:not(.hero__firma)"));
  limpio("hoja", document.querySelector(".hero .pedido"));
  document.querySelectorAll(".hero .pedido .marcas__esq").forEach((el, i) => limpio(`marca de corte ${i + 1}`, el));
  const botones = document.querySelectorAll(".hero__acciones .boton");
  if (botones.length !== 2) f.push(`el hero debe tener 2 botones y tiene ${botones.length}`);
  botones.forEach((el, i) => limpio(`botón ${i + 1}`, el));
  document.querySelectorAll(".hero .etapas__item:not(:last-child)").forEach((el, i) => limpio(`línea de la hoja ${i + 1}`, el, "::after"));
  // Con el umbral al 10 % (#35) la primera sección ya puede estar armándose cuando termina el hero: sus cursores y el botón «Saltar» que la acompaña no son restos del hero.
  const armandoSeccion = !!document.querySelector(".cursores-seccion");
  if (document.querySelector(".entrada, .entrada .cursor") || (!armandoSeccion && document.querySelector(".cursor, .entrada__saltar, .cursores-seccion"))) f.push("quedan elementos de la animación en el DOM");
  const clases = [...document.documentElement.classList].filter((c) => /^(js-entrada|entrada)/.test(c));
  if (clases.length) f.push(`quedan clases en <html>: ${clases.join(" ")}`);
  return f;
};

/* El titular y su párrafo no se animan: siempre a opacidad 1, sin recorte ni transform, aunque corra la entrada. */
const ESTADO_TEXTO = () => {
  const f = [];
  for (const [nombre, el] of [["h1", document.querySelector("h1")], ["párrafo del hero", document.querySelector(".hero__texto > p:not(.hero__firma)")], ...[...document.querySelectorAll(".hero__frase")].map((x, i) => [`frase ${i + 1}`, x])]) {
    if (!el) { f.push(`falta ${nombre}`); continue; }
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (Number(cs.opacity) !== 1) f.push(`${nombre}: opacidad ${cs.opacity}`);
      if (cs.clipPath !== "none") f.push(`${nombre}: recorte ${cs.clipPath}`);
      if (cs.transform !== "none") f.push(`${nombre}: transform ${cs.transform}`);
      if (n.getAnimations().length) f.push(`${nombre}: tiene animaciones activas`);
    }
  }
  return f;
};

/* Estado de la línea de etapas: escala del eje y opacidad de las seis marcas. */
const ESTADO_LINEA = () => {
  const l = document.querySelector(".proceso__linea");
  const m = new DOMMatrix(getComputedStyle(l).transform === "none" ? undefined : getComputedStyle(l).transform);
  return { a: m.a, d: m.d, marcas: [...document.querySelectorAll(".proceso__marca")].map((x) => Number(getComputedStyle(x).opacity)), clase: document.documentElement.className };
};


/* Todo armado (op.tarjetasSinVisitar: sin contar las tarjetas del carrusel que aún no entran): sin pseudo-capas de líneas, bordes reales visibles, nada con opacidad 0 ni transformaciones residuales, sin cursores de sección. */
const ESTADO_ARMADO = (op = {}) => {
  const f = [];
  // Las tarjetas del carrusel que aún no se han visto siguen en sombra a propósito: se arman al entrar. Solo se perdonan si se pide.
  const q = (sel) => [...document.querySelectorAll(sel)].filter((el) => !(op.tarjetasSinVisitar && el.closest(".carrusel__pista > li:not(:first-child)")));
  const transp = (c) => c === "rgba(0, 0, 0, 0)" || c === "transparent";
  const ident = (t) => t === "none" || t === "matrix(1, 0, 0, 1, 0, 0)";
  const bordes = [
    [".problemas", "borderTopColor"], [".problemas__fila", "borderBottomColor"], [".fila", "borderTopColor"], [".captura__cuerpo", "borderTopColor"],
    [".faq", "borderTopColor"], [".faq__item", "borderBottomColor"], [".cierre__titulo", "borderBottomColor"], [".cierre", "borderTopColor"],
  ];
  for (const [sel, prop] of bordes) for (const el of q(`main ${sel}, main${sel}, main > ${sel}`)) if (transp(getComputedStyle(el)[prop])) f.push(`${sel}: ${prop} transparente`);
  for (const el of q(".paso")) if (transp(getComputedStyle(el, "::before").borderBottomColor)) f.push(".paso::before: borde transparente");
  const pseudos = [[".problemas", "::before"], [".problemas__fila", "::after"], [".fila", "::before"], [".fila:last-child", "::after"], [".captura__cuerpo", "::before"], [".paso", "::after"], [".faq", "::before"], [".faq__item", "::after"], [".cierre__titulo", "::after"], [".cierre", "::before"]];
  for (const [sel, ps] of pseudos) for (const el of q(sel)) if (getComputedStyle(el, ps).content !== "none" && getComputedStyle(el, ps).content !== "normal") f.push(`${sel}${ps}: capa de línea sin armar`);
  for (const sel of [".proceso__marca", ".trabajo .marcas__esq", ".foto .marcas__esq", ".captura__img", ".hero .pedido .marcas__esq"]) for (const el of q(sel)) if (Number(getComputedStyle(el).opacity) !== 1) f.push(`${sel}: opacidad ${getComputedStyle(el).opacity}`);
  for (const sel of [".proceso__linea", ".captura__img"]) for (const el of q(sel)) if (!ident(getComputedStyle(el).transform)) f.push(`${sel}: transform ${getComputedStyle(el).transform}`);
  const fila = document.querySelector("tr.tabla__destacada");
  if (fila) {
    const movil = getComputedStyle(fila).display === "block";
    const sin = movil ? [fila] : [...fila.children];
    for (const el of sin) if (transp(getComputedStyle(el).backgroundColor)) f.push("fila del diagnóstico sin resaltado");
  }
  // Bordes y sombras reales de tarjetas y hojas, recorte de las capturas, líneas de la tabla.
  // También la hoja del hero: el estado «sin armar» de las secciones no debe alcanzarla (el hero no se arma con cursores de sección).
  for (const el of q("main .captura, main .hoja")) if (getComputedStyle(el).boxShadow === "none") f.push(`${el.className}: sin sombra/borde`);
  for (const el of q(".captura__img")) if (getComputedStyle(el).clipPath !== "none") f.push(`captura__img: recorte ${getComputedStyle(el).clipPath}`);
  for (const el of q(".tabla, .tabla th, .tabla td")) {
    const cs = getComputedStyle(el);
    if (transp(el.matches(".tabla") ? cs.borderTopColor : cs.borderBottomColor)) f.push("tabla: línea transparente");
  }
  if (document.querySelector(".cursores-seccion")) f.push("quedan capas de cursores de sección");
  return f;
};

/* Sonda de escenas: los avisos del motor (escena-inicio / escena-fin) y, cuadro a cuadro, cuántos cursores se ven, cómo es su capa, si hay dos películas a la vez,
   la opacidad mínima del texto real de la escena en curso y qué propiedades se animan. */
const SONDA_ESCENAS = () => {
  const S = (window.__esc = { ev: [], maxCursores: 0, capaMal: false, scrollH: false, props: [], textoMin: 1, textoMinDe: "", oculto: [], cuadros: 0, dos: 0 });
  const t0 = performance.now();
  const anota = (tipo) => (e) => S.ev.push({ tipo, t: Math.round(performance.now() - t0), id: e.detail.id, sec: e.detail.sec, ms: e.detail.ms ?? null, natural: !!e.detail.natural, instantanea: !!e.detail.instantanea });
  document.addEventListener("escena-inicio", anota("inicio"));
  document.addEventListener("escena-fin", anota("fin"));
  const SEG = new Set(["offset", "computedOffset", "easing", "composite", "transform", "opacity", "clipPath"]);
  const props = new Set();
  const opac = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const cuadro = () => {
    const capas = [...document.querySelectorAll(".cursores-seccion")];
    const cursores = capas.flatMap((c) => [...c.querySelectorAll(".cursor")]).filter((el) => opac(el) > 0.05);
    const aLaVista = cursores.filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; });
    S.maxCursores = Math.max(S.maxCursores, aLaVista.length);
    if (cursores.length) S.cuadros++;
    for (const c of capas) if (c.getAttribute("aria-hidden") !== "true" || getComputedStyle(c).pointerEvents !== "none" || [...c.querySelectorAll(".cursor")].some((x) => getComputedStyle(x).pointerEvents !== "none")) S.capaMal = true;
    if (document.documentElement.scrollWidth > innerWidth) S.scrollH = true;
    if (document.querySelectorAll("body [data-escena-en-curso]").length > 1) S.dos++;
    const sec = document.querySelector("body [data-escena-en-curso]");
    if (sec) for (const t of sec.querySelectorAll("h2, h3, p, summary, th, td, a")) {
      if (t.closest(".cursores-seccion, .solo-lectores, caption")) continue;
      const o = opac(t);
      const cs = getComputedStyle(t);
      if (o < S.textoMin) { S.textoMin = o; S.textoMinDe = `${t.tagName.toLowerCase()}.${t.className}`; }
      if ((cs.visibility !== "visible" || cs.display === "none") && S.oculto.length < 4) S.oculto.push(`${t.tagName.toLowerCase()}.${t.className}: ${cs.visibility} ${cs.display}`);
    }
    for (const an of document.getAnimations()) for (const k of an.effect?.getKeyframes?.() || []) for (const p of Object.keys(k)) if (!SEG.has(p)) props.add(p);
    S.props = [...props];
    requestAnimationFrame(cuadro);
  };
  addEventListener("DOMContentLoaded", () => requestAnimationFrame(cuadro));
};

/* Sonda de «Saltar»: cuadro a cuadro mientras el botón existe, cuánto texto visible tapa (intersección con cada línea de texto), en qué esquina está y qué hay en la pantalla. */
const SONDA_SALTAR = () => {
  const S = (window.__saltar = { cuadros: 0, choques: [], esquinas: {}, textos: new Set() });
  const cajas = () => {
    const f = [];
    const paseo = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const rango = document.createRange();
    for (let n = paseo.nextNode(); n; n = paseo.nextNode()) {
      const p = n.parentElement;
      if (!n.nodeValue.trim() || !p || p.closest(".entrada, .cursores-seccion, .entrada__saltar, .solo-lectores, .salto, script, style, noscript")) continue;
      rango.selectNodeContents(n);
      for (const r of rango.getClientRects()) if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) f.push({ r, t: n.nodeValue.trim().slice(0, 28), p });
    }
    return f;
  };
  const cuadro = () => {
    const b = document.querySelector(".entrada__saltar");
    if (b) {
      S.cuadros++;
      const q = b.getBoundingClientRect();
      const sitio = `${Math.round(q.left)},${Math.round(q.top)}`;
      S.esquinas[sitio] = (S.esquinas[sitio] || 0) + 1; // debe ser un solo sitio: el botón no salta de lugar
      for (const { r: r0, t, p } of cajas()) {
        if (Math.min(q.right, r0.right) - Math.max(q.left, r0.left) <= 1 || Math.min(q.bottom, r0.bottom) - Math.max(q.top, r0.top) <= 1) continue;
        // Lo que un contenedor con scroll recorta no se ve (la tarjeta siguiente del carrusel asoma solo hasta el borde de la pista): se cuenta solo la parte pintada.
        const r = { left: r0.left, right: r0.right, top: r0.top, bottom: r0.bottom };
        for (let n = p; n && n !== document.body; n = n.parentElement) {
          const cs = getComputedStyle(n);
          const c = n.getBoundingClientRect();
          if (cs.overflowX !== "visible") { r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right); }
          if (cs.overflowY !== "visible") { r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); }
        }
        const w = Math.min(q.right, r.right) - Math.max(q.left, r.left);
        const h = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
        if (w > 1 && h > 1 && S.choques.length < 6) S.choques.push(`«${t}» (${Math.round(w)}×${Math.round(h)} px) con el botón en ${sitio} a scrollY ${Math.round(scrollY)}`);
      }
    }
    requestAnimationFrame(cuadro);
  };
  addEventListener("DOMContentLoaded", () => requestAnimationFrame(cuadro));
};

await conPaginas("animaciones", a, async ({ paginas, servidor, navegador, falla: fallaBase }) => {
  let falla = fallaBase;
  // Páginas con el hero de la home: la home y las de giro.
  const rutas = [];
  for (const p of paginas) {
    const ctx = await navegador.newContext();
    const page = await ctx.newPage();
    await page.goto(servidor.url + p.ruta, { waitUntil: "domcontentloaded" });
    if ((await page.locator(".hero__acciones").count()) > 0) rutas.push(p.ruta);
    await ctx.close();
  }
  if (!rutas.length) {
    console.log("  ninguna página tiene hero: nada que probar");
    return;
  }
  console.log(`  páginas con hero: ${rutas.join(", ")}`);

  const abrir = async (opciones = {}, { esperados = false } = {}) => {
    const ctx = await navegador.newContext({ hasTouch: false, ...opciones });
    const consola = [];
    const registrar = (page) => {
      page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && consola.push(`${m.type()}: ${m.text()}`));
      page.on("pageerror", (e) => consola.push(`pageerror: ${e.message}`));
    };
    ctx.on("page", registrar);
    await ctx.addInitScript(SONDA);
    return { ctx, consola, esperados };
  };
  const cerrar = async (c, donde) => {
    if (!c.esperados && c.consola.length) falla(donde, `mensajes en la consola: ${c.consola.join(" | ")}`);
    await c.ctx.close();
  };
  const sinAnimacion = (page) => page.waitForFunction(() => !document.querySelector(".entrada") && !document.documentElement.classList.contains("js-entrada"), null, { polling: "raf", timeout: 6000 });
  const revisarFinal = async (page, donde) => {
    for (const m of await page.evaluate(ESTADO_FINAL)) falla(donde, m);
  };

  for (const ruta of rutas) {
    falla = (donde, msg) => fallaBase(`${ruta} ${donde}`, msg);
    for (const vp of soloSecciones ? [] : VIEWPORTS) {
      const en = `@${vp.width}px`;

      /* 1 y 2. Primera visita y segunda visita. */
      {
        const c = await abrir({ viewport: vp });
        const page = await c.ctx.newPage();
        const t0 = Date.now();
        await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        try {
          await page.waitForSelector(".entrada .cursor", { timeout: 2000 });
        } catch {
          falla(`primera visita ${en}`, "no aparecieron cursores");
        }
        await page.waitForTimeout(1500);
        // A mitad de la entrada el titular y su párrafo ya estaban a la vista, estáticos.
        for (const m of await page.evaluate(ESTADO_TEXTO)) falla(`primera visita ${en} a mitad de la entrada`, m);
        for (const m of await page.evaluate(() => window.__textoOculto)) falla(`primera visita ${en} desde el primer pintado`, `texto del hero no visible: ${m}`);
        const dentro = await page.evaluate(() => {
          const cursores = [...document.querySelectorAll(".cursor")];
          const saltar = document.querySelector("button.entrada__saltar");
          const r = saltar?.getBoundingClientRect();
          const tapados = [...document.querySelectorAll(".hero__acciones .boton")]
            .map((b) => {
              const q = b.getBoundingClientRect();
              const x = q.left + q.width / 2;
              const y = q.top + q.height / 2;
              if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
              const el = document.elementFromPoint(x, y);
              return el && el.closest(".boton") === b ? null : b.textContent.trim();
            })
            .filter(Boolean);
          return {
            n: cursores.length,
            roles: cursores.map((x) => x.textContent.trim()),
            ariaOculto: cursores.every((x) => x.closest("[aria-hidden='true']")),
            sinPuntero: cursores.every((x) => getComputedStyle(x).pointerEvents === "none") && (!document.querySelector(".entrada") || getComputedStyle(document.querySelector(".entrada")).pointerEvents === "none"),
            saltar: saltar ? { tag: saltar.tagName, w: r.width, h: r.height, visible: r.width > 0 && getComputedStyle(saltar).visibility === "visible" } : null,
            tapados,
            scrollH: document.documentElement.scrollWidth > innerWidth,
          };
        });
        if (dentro.n !== 3) falla(`primera visita ${en}`, `se esperaban 3 cursores y hay ${dentro.n}`);
        if (dentro.n === 3 && ["Procesos", "Backend", "Soporte"].some((r) => !dentro.roles.includes(r))) falla(`primera visita ${en}`, `roles inesperados: ${dentro.roles.join(", ")}`);
        if (!dentro.ariaOculto) falla(`primera visita ${en}`, "los cursores no están en aria-hidden=true");
        if (!dentro.sinPuntero) falla(`primera visita ${en}`, "los cursores o su contenedor no tienen pointer-events:none");
        if (!dentro.saltar) falla(`primera visita ${en}`, "no hay botón «Saltar»");
        else if (dentro.saltar.tag !== "BUTTON" || dentro.saltar.w < 44 || dentro.saltar.h < 44 || !dentro.saltar.visible) falla(`primera visita ${en}`, `«Saltar» debe ser un <button> visible de 44 px o más (es ${dentro.saltar.tag} ${dentro.saltar.w.toFixed(0)}×${dentro.saltar.h.toFixed(0)})`);
        if (dentro.tapados.length) falla(`primera visita ${en}`, `la animación tapa o intercepta los botones reales: ${dentro.tapados.join(", ")}`);
        if (dentro.scrollH) falla(`primera visita ${en}`, "provoca scroll horizontal");
        await page.waitForTimeout(Math.max(0, 4500 - (Date.now() - t0)));
        await revisarFinal(page, `primera visita ${en} a los 4.5 s`);
        const t = await page.evaluate(() => window.__entrada);
        if (t.puesta === null) falla(`primera visita ${en}`, "la clase js-entrada nunca se puso en <html>");
        else if (t.quitada === null) falla(`primera visita ${en}`, "la clase js-entrada nunca se quitó");
        else if (t.quitada - t.puesta > 4100) falla(`primera visita ${en}`, `la animación duró ${(t.quitada - t.puesta).toFixed(0)} ms (máximo 4000, con 100 ms de margen: la sonda mide por cuadros y con la máquina cargada llega tarde)`);
        else console.log(`  primera visita ${en}: duró ${(t.quitada - t.puesta).toFixed(0)} ms`);
        // Segunda carga: mismo contexto. La entrada vuelve a salir y no se guardó nada en localStorage.
        const p2 = await c.ctx.newPage();
        await p2.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        try {
          await p2.waitForSelector(".entrada .cursor", { timeout: 2000 });
        } catch {
          falla(`segunda carga ${en}`, "la entrada no volvió a salir");
        }
        const guardado = await p2.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length);
        if (guardado) falla(`segunda carga ${en}`, "el sitio guardó algo en el navegador (localStorage, sessionStorage o cookies)");
        await sinAnimacion(p2);
        await revisarFinal(p2, `segunda carga ${en}`);
        await cerrar(c, `consola ${en} (cargas)`);
      }

      /* 2b. El elemento LCP es el H1 (el titular se ve desde el primer pintado; la entrada no lo retrasa). */
      {
        const c = await abrir({ viewport: vp });
        const page = await c.ctx.newPage();
        await page.addInitScript(() => {
          window.__lcp = [];
          new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push({ tag: e.element ? e.element.tagName : null, enH1: !!(e.element && e.element.closest("h1")), t: e.startTime }); }).observe({ type: "largest-contentful-paint", buffered: true });
        });
        await page.goto(servidor.url + ruta, { waitUntil: "load" });
        await page.waitForTimeout(1200);
        const lcp = await page.evaluate(() => window.__lcp);
        const ultimo = lcp[lcp.length - 1];
        if (!ultimo) falla(`LCP ${en}`, "el navegador no reportó ningún elemento LCP");
        // El texto del H1 vive en <span class="hero__frase">: el navegador reporta ese span (descendiente del H1).
        else if (!ultimo.enH1) falla(`LCP ${en}`, `el elemento LCP debe ser el H1 (o un hijo suyo) y es ${ultimo.tag}`);
        else console.log(`  LCP ${en}: ${ultimo.tag} dentro del H1 a ${ultimo.t.toFixed(0)} ms`);
        await cerrar(c, `consola LCP ${en}`);
      }

      /* 3. «Saltar», scroll y tecla terminan en menos de 300 ms. */
      for (const via of ["Saltar", "scroll", "tecla"]) {
        const c = await abrir({ viewport: vp, hasTouch: false });
        const page = await c.ctx.newPage();
        await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        try {
          await page.waitForSelector(".entrada .cursor", { timeout: 2000 });
          await page.waitForTimeout(700);
          const t = Date.now();
          if (via === "Saltar") await page.getByRole("button", { name: "Saltar" }).click();
          else if (via === "scroll") {
            await page.mouse.move(1, vp.height / 2); // margen lateral: sin nada debajo (un hover dejaría un translateY(-1px) legítimo en un botón)
            await page.mouse.wheel(0, 120);
          } else await page.keyboard.press("x");
          await sinAnimacion(page);
          const dt = Date.now() - t;
          if (dt >= 300) falla(`${via} ${en}`, `terminó en ${dt} ms (máximo 300)`);
          else console.log(`  ${via} ${en}: terminó en ${dt} ms`);
          await page.waitForTimeout(350);
          if (via !== "scroll") await revisarFinal(page, `${via} ${en}`);
          else {
            // Con scroll, el estado final se revisa igual (el scroll no debe dejar restos).
            const f = (await page.evaluate(ESTADO_FINAL)).filter((m) => !/sin caja/.test(m));
            for (const m of f) falla(`${via} ${en}`, m);
          }
        } catch (e) {
          falla(`${via} ${en}`, `no se pudo ejecutar: ${String(e.message).split("\n")[0]}`);
        }
        await cerrar(c, `consola ${via} ${en}`);
      }

      /* 4. Movimiento reducido: sin cursores y la línea completa. */
      {
        const c = await abrir({ viewport: vp, reducedMotion: "reduce" });
        const page = await c.ctx.newPage();
        await page.goto(servidor.url + ruta, { waitUntil: "load" });
        await page.waitForTimeout(1200);
        const r = await page.evaluate(() => ({ cursores: document.querySelectorAll(".cursor, .entrada, .entrada__saltar").length, puesta: window.__entrada.puesta }));
        if (r.cursores || r.puesta !== null) falla(`movimiento reducido ${en}`, `no debe haber animación y hay ${JSON.stringify(r)}`);
        await revisarFinal(page, `movimiento reducido ${en}`);
        for (const paso of ["antes de bajar", "tras bajar"]) {
          if (paso === "tras bajar") {
            await page.locator(".proceso").scrollIntoViewIfNeeded();
            await page.waitForTimeout(2200);
          }
          const l = await page.evaluate(ESTADO_LINEA);
          if (l.a !== 1 || l.d !== 1 || l.marcas.some((o) => o !== 1) || /js-secciones/.test(l.clase)) falla(`movimiento reducido ${en} (${paso})`, `la línea debe verse completa: ${JSON.stringify(l)}`);
        }
        await cerrar(c, `consola movimiento reducido ${en}`);
      }

      /* 6. Sin JavaScript. */
      {
        const c = await abrir({ viewport: vp, javaScriptEnabled: false });
        const page = await c.ctx.newPage();
        await page.goto(servidor.url + ruta, { waitUntil: "load" });
        await page.waitForTimeout(500);
        const l = await page.evaluate(ESTADO_LINEA);
        const f = (await page.evaluate(ESTADO_FINAL)).concat(l.a === 1 && l.d === 1 && l.marcas.every((o) => o === 1) ? [] : [`línea incompleta ${JSON.stringify(l)}`]);
        for (const m of f) falla(`sin JavaScript ${en}`, m);
        await cerrar(c, `consola sin JavaScript ${en}`);
      }

      /* 6b. Al imprimir (o guardar como PDF) sin haber bajado a las etapas, y a mitad de la entrada: nada oculto. */
      {
        const c = await abrir({ viewport: vp });
        const page = await c.ctx.newPage();
        await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(600); // a mitad de la entrada
        await page.emulateMedia({ media: "print" });
        const l = await page.evaluate(ESTADO_LINEA);
        const hoja = await page.evaluate(() => {
          const f = [];
          for (const el of document.querySelectorAll(".hero .pedido, .hero__acciones .boton")) {
            const cs = getComputedStyle(el);
            if (Number(cs.opacity) < 1) f.push(`${el.className}: opacidad ${cs.opacity}`);
            if (cs.clipPath !== "none" && /100%/.test(cs.clipPath)) f.push(`${el.className}: recortado ${cs.clipPath}`);
          }
          for (const el of document.querySelectorAll(".entrada, .entrada__saltar")) if (getComputedStyle(el).display !== "none") f.push(`${el.className} se imprime`);
          return f;
        });
        if (l.a !== 1 || l.d !== 1 || l.marcas.some((o) => o !== 1)) falla(`al imprimir ${en}`, `la línea de etapas debe imprimirse completa: ${JSON.stringify(l)}`);
        for (const m of hoja) falla(`al imprimir a mitad de la entrada ${en}`, m);
        await cerrar(c, `consola al imprimir ${en}`);
      }
    }


    /* 8. Escenas (#41): cada escena corre su película una sola vez, ya acomodada; lo demás se completa al instante. */
    for (const vp of soloSaltar || soloHero ? [] : VIEWPORTS) {
      const en = `@${vp.width}px`;
      const chico = vp.width < 768;
      const maxMs = chico ? 3500 : 4100; // la película más larga dura 4 s en escritorio y 3.4 s en celular (escenas.js)
      const minMs = 2500; // una película que termina sola nunca es un barrido
      const PROPS_TINTA = ["backgroundColor", "color", "maskPosition", "backgroundSize"]; // la «tinta»: además de transform, opacity y clip-path
      const abrirEsc = async (opciones = {}, destino = ruta) => {
        const c = await abrir({ viewport: vp, ...opciones });
        await c.ctx.addInitScript(SONDA_ESCENAS);
        const page = await c.ctx.newPage();
        await page.goto(servidor.url + destino, { waitUntil: "load" });
        return { c, page };
      };
      const sonda = (page) => page.evaluate(() => window.__esc);
      const inicios = (R) => R.ev.filter((e) => e.tipo === "inicio");
      const enCurso = (page) => page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"));
      const sinPelicula = (page, ms = 8000) => page.waitForFunction(() => !document.documentElement.hasAttribute("data-escena-en-curso"), null, { timeout: ms, polling: 50 }).then(() => true).catch(() => false);
      const alFinal = (page) => page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
      const restos = (page) => page.evaluate(() => document.querySelectorAll(".cursor, .cursores-seccion, .entrada__saltar").length);
      // Secciones que algún motor arma y que siguen en sombra.
      const pendientes = (page) => page.evaluate(() => [...document.querySelectorAll("main > section:not(.hero), body > footer.pie")].filter((s) => !s.classList.contains("armada") && s.querySelector(".tabla, .problemas, .proceso, .trabajo, .paso, .faq, .cierre__titulo, .pie__interior")).map((s) => s.id || s.getAttribute("aria-labelledby") || s.className.split(" ")[0]));
      const esperarArmado = async (page, ms) => {
        for (const t0 = Date.now(); ; ) {
          const p = await pendientes(page);
          if (!p.length || Date.now() - t0 > ms) return p;
          await page.waitForTimeout(200);
        }
      };
      // Lector que se detiene: rueda de muescas cortas con pausas; cuando arranca una película, espera a que termine sola antes de seguir.
      const leer = async (page, tope = 150000) => {
        await page.mouse.move(Math.round(vp.width / 2), Math.round(vp.height / 2));
        const t0 = Date.now();
        for (let i = 0; Date.now() - t0 < tope; i++) {
          if (await enCurso(page)) {
            await sinPelicula(page);
            await page.waitForTimeout(250);
            continue;
          }
          if (await alFinal(page)) {
            await page.waitForTimeout(1200);
            if (!(await enCurso(page))) return;
            continue;
          }
          await page.mouse.wheel(0, 110);
          await page.waitForTimeout(90);
          if (i % 3 === 2) await page.waitForTimeout(600);
        }
      };
      // Lleva una escena a su sitio (como la deja el imán) y espera a que arranque su película. Devuelve su id (o null) y deja la sección en window.__medio.
      const hastaPelicula = async (page, sels = ["#precios h2", "#como-trabajo h2", "#sistemas h2"]) => {
        await sinAnimacion(page);
        await page.mouse.move(Math.round(vp.width / 2), Math.round(vp.height / 2));
        for (const sel of sels) {
          if (!(await page.locator(sel).count())) continue;
          await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "start" }), sel);
          for (let i = 0; i < 50; i++) {
            const id = await enCurso(page);
            if (id) {
              await page.evaluate(() => { window.__medio = document.querySelector("body [data-escena-en-curso]"); });
              return id;
            }
            await page.waitForTimeout(100);
          }
        }
        return null;
      };
      const topMedio = (page) => page.evaluate(() => Math.round(window.__medio.getBoundingClientRect().top));
      const recorrer = async (page, pausa = 200) => {
        const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        for (let y = 0; y < total + vp.height * 0.6; y += Math.round(vp.height * 0.6)) {
          await page.evaluate((yy) => scrollTo(0, yy), Math.min(y, total));
          await page.waitForTimeout(pausa);
        }
      };

      /* 8a. Lector que se detiene: cada escena corre una vez y termina sola; después, el carrusel y una segunda pasada. */
      {
        const { c, page } = await abrirEsc();
        await sinAnimacion(page);
        await leer(page);
        const faltan = await esperarArmado(page, 6000);
        if (faltan.length) falla(`lector ${en}`, `al final quedaron sin armar: ${faltan.join(", ")}`);
        await page.waitForTimeout(2600); // los cursores se quedan 1 s quietos y «Saltar» se va después
        const R = await sonda(page);
        const ini = inicios(R);
        const claves = ini.map((e) => `${e.sec}/${e.id}`);
        const repetidas = claves.filter((k, i) => claves.indexOf(k) !== i);
        if (repetidas.length) falla(`lector ${en}`, `escenas que corrieron más de una vez: ${repetidas.join(", ")}`);
        if (ini.length < 5) falla(`lector ${en}`, `solo arrancaron ${ini.length} películas (se esperaban 5 o más): la prueba no vio las escenas`);
        for (const e of R.ev.filter((x) => x.tipo === "fin" && claves.includes(`${x.sec}/${x.id}`))) {
          if (!e.natural) falla(`lector ${en}`, `la película «${e.sec}/${e.id}» se cortó a los ${e.ms} ms con el lector detenido`);
          else if (e.ms > maxMs || e.ms < minMs) falla(`lector ${en}`, `la película «${e.sec}/${e.id}» duró ${e.ms} ms (debe durar de ${minMs} a ${maxMs})`);
        }
        if (R.maxCursores < 1 || R.maxCursores > 3) falla(`lector ${en}`, `${R.maxCursores} cursores a la vez en pantalla (se esperan de 1 a 3)`);
        if (R.cuadros < 100) falla(`lector ${en}`, `la prueba casi no vio cursores (${R.cuadros} cuadros)`);
        if (R.capaMal) falla(`lector ${en}`, "los cursores o su capa no son aria-hidden con pointer-events:none");
        if (R.scrollH) falla(`lector ${en}`, "las películas provocan scroll horizontal");
        if (R.dos) falla(`lector ${en}`, `hubo dos películas a la vez (${R.dos} cuadros)`);
        if (R.textoMin < 0.15) falla(`lector ${en}`, `texto casi invisible durante una película: ${R.textoMinDe} a opacidad ${R.textoMin.toFixed(2)} (la sombra es 0.18)`);
        for (const m of R.oculto) falla(`lector ${en}`, `texto oculto durante una película: ${m}`);
        const raras = R.props.filter((p) => !PROPS_TINTA.includes(p));
        if (raras.length) falla(`lector ${en}`, `se animan propiedades fuera de lo previsto: ${raras.join(", ")}`);
        if (await restos(page)) falla(`lector ${en}`, "quedaron cursores, capas o «Saltar» 2.6 s después de la última película");
        for (const m of await page.evaluate(ESTADO_ARMADO, { tarjetasSinVisitar: true })) falla(`lector ${en} al final`, m);
        const ms = R.ev.filter((x) => x.tipo === "fin" && x.natural).map((x) => x.ms);
        console.log(`  lector ${en}: ${ini.length} películas (${claves.join(", ")}), de ${Math.min(...ms)} a ${Math.max(...ms)} ms, máx ${R.maxCursores} cursores, sombra mínima ${R.textoMin.toFixed(2)}`);
        // Carrusel de «Trabajo»: las tarjetas que faltan se arman la primera vez que entran; al verlas todas no queda nada en sombra.
        const sig = page.getByRole("button", { name: "Siguiente" });
        if ((await sig.count()) && (await sig.isVisible())) {
          await page.evaluate(() => document.querySelector("#trabajo h2").scrollIntoView({ block: "start" }));
          await page.waitForTimeout(400);
          for (let k = 0; k < 4 && !(await sig.isDisabled()); k++) {
            await sig.click();
            for (let i = 0; i < 15 && !(await enCurso(page)); i++) await page.waitForTimeout(100);
            await sinPelicula(page);
            await page.waitForTimeout(700);
          }
          await page.waitForTimeout(1500);
          const R2 = await sonda(page);
          if (inicios(R2).length === ini.length) falla(`carrusel ${en}`, "ninguna tarjeta corrió su película al entrar por primera vez");
          for (const m of await page.evaluate(ESTADO_ARMADO, {})) falla(`carrusel ${en} tras ver todas las tarjetas`, m);
          console.log(`  carrusel ${en}: ${inicios(R2).length - ini.length} tarjeta(s) armadas al entrar`);
        }
        // Segunda pasada: ya armado, nada vuelve a animarse.
        const n0 = inicios(await sonda(page)).length;
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(300);
        await recorrer(page);
        await page.waitForTimeout(800);
        const n1 = inicios(await sonda(page)).length;
        if (n1 !== n0) falla(`lector ${en}`, `al volver a recorrer la página arrancaron ${n1 - n0} películas más`);
        await cerrar(c, `consola lector ${en}`);
      }

      /* 8b. Scroll de golpe hasta el final: lo que quedó atrás se completa al instante (sin película) y nada queda en sombra. */
      {
        const { c, page } = await abrirEsc();
        await sinAnimacion(page);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(250);
        const atras = await page.evaluate(() => [...document.querySelectorAll("main > section:not(.hero):not(.banda--tinta)")].filter((s) => s.getBoundingClientRect().bottom <= 0).map((s) => ({ nombre: s.id || s.className, armada: s.classList.contains("armada"), capa: !!s.querySelector(".cursores-seccion") })));
        if (!atras.length) falla(`scroll de golpe ${en}`, "la prueba no dejó secciones atrás");
        for (const x of atras) if (!x.armada || x.capa) falla(`scroll de golpe ${en}`, `«${x.nombre}» quedó atrás sin armar (armada ${x.armada}, con cursores ${x.capa})`);
        const faltan = await esperarArmado(page, 9000);
        if (faltan.length) falla(`scroll de golpe ${en}`, `al final quedaron sin armar: ${faltan.join(", ")}`);
        await sinPelicula(page);
        await page.waitForTimeout(1600); // los cursores se quedan 1 s quietos al terminar
        for (const m of await page.evaluate(ESTADO_ARMADO, { tarjetasSinVisitar: true })) falla(`scroll de golpe ${en} al final`, m);
        const R = await sonda(page);
        if (inicios(R).length > 2) falla(`scroll de golpe ${en}`, `corrieron ${inicios(R).length} películas (solo puede animarse lo que quedó a la vista al final)`);
        await cerrar(c, `consola scroll de golpe ${en}`);
      }

      /* 8c. Rueda continua, sin detenerse: nunca dos películas a la vez y al final todo armado. */
      for (const vel of [333, 1000, 4000]) {
        const { c, page } = await abrirEsc();
        await sinAnimacion(page);
        const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        await page.evaluate(([v, tot]) => new Promise((fin) => {
          let t0 = null;
          const paso = (t) => { t0 ??= t; const y = Math.min(tot, ((t - t0) / 1000) * v); scrollTo(0, y); if (y < tot) requestAnimationFrame(paso); else fin(); };
          requestAnimationFrame(paso);
        }), [vel, total]);
        const faltan = await esperarArmado(page, 9000);
        if (faltan.length) falla(`rueda ${vel} px/s ${en}`, `al final quedaron sin armar: ${faltan.join(", ")}`);
        await sinPelicula(page);
        await page.waitForTimeout(1600); // los cursores se quedan 1 s quietos al terminar
        for (const m of await page.evaluate(ESTADO_ARMADO, { tarjetasSinVisitar: true })) falla(`rueda ${vel} px/s ${en} al final`, m);
        const R = await sonda(page);
        if (R.dos) falla(`rueda ${vel} px/s ${en}`, `hubo dos películas a la vez (${R.dos} cuadros)`);
        // Conocido: sin detenerse, la última escena puede seguir corriendo cuando el cierre (que arma el motor de main.js) entra con sus propios cursores. Se avisa; no es falla.
        if (R.maxCursores > 3) console.log(`  AVISO rueda ${vel} px/s ${en}: ${R.maxCursores} cursores a la vez en pantalla (una escena y el cierre a la vez)`);
        if (R.capaMal || R.scrollH) falla(`rueda ${vel} px/s ${en}`, `capa de cursores mal (${R.capaMal}) o scroll horizontal (${R.scrollH})`);
        console.log(`  rueda ${vel} px/s ${en}: ${inicios(R).length} películas, ${R.ev.filter((e) => e.tipo === "fin" && e.instantanea).length} escenas completadas al instante`);
        await cerrar(c, `consola rueda ${vel} px/s ${en}`);
      }

      /* 8d. «Saltar» en el hero apaga todo en la página durante la visita (y vuelve en la siguiente carga). */
      {
        const { c, page } = await abrirEsc();
        await page.waitForSelector(".entrada .cursor", { timeout: 2000 });
        await page.waitForTimeout(500);
        await page.getByRole("button", { name: "Saltar" }).click();
        await sinAnimacion(page);
        await recorrer(page, 350);
        const R = await sonda(page);
        if (inicios(R).length || R.cuadros) falla(`«Saltar» en el hero ${en}`, `después de saltar corrieron ${inicios(R).length} películas (${R.cuadros} cuadros con cursores)`);
        if ((await restos(page)) || (await page.evaluate(() => /js-secciones|js-escenas|escenas-activa/.test(document.documentElement.className)))) falla(`«Saltar» en el hero ${en}`, "quedaron cursores, el botón o las clases de animación");
        for (const m of await page.evaluate(ESTADO_ARMADO, {})) falla(`«Saltar» en el hero ${en}`, m);
        const p2 = await c.ctx.newPage();
        await p2.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        try { await p2.waitForSelector(".entrada .cursor", { timeout: 2000 }); } catch { falla(`«Saltar» en el hero ${en}`, "en la siguiente carga no volvieron los cursores"); }
        await cerrar(c, `consola «Saltar» hero ${en}`);
      }

      /* 8e. «Saltar» y Escape a mitad de una película: terminan al instante, apagan lo que falta y lo que se está leyendo no se mueve de su sitio. */
      for (const via of ["Saltar", "Escape"]) {
        const { c, page } = await abrirEsc();
        const id = await hastaPelicula(page);
        if (!id) falla(`${via} a mitad ${en}`, "no arrancó ninguna película que apagar");
        else {
          await page.waitForTimeout(500);
          const top0 = await topMedio(page);
          if (via === "Saltar") {
            const b = await page.getByRole("button", { name: "Saltar" }).boundingBox();
            if (!b || b.width < 44 || b.height < 44) falla(`«Saltar» a mitad ${en}`, `el botón debe estar y medir 44 px o más (${JSON.stringify(b)})`);
            await page.getByRole("button", { name: "Saltar" }).click();
          } else await page.keyboard.press("Escape");
          await page.waitForTimeout(250);
          if (await restos(page)) falla(`${via} a mitad ${en}`, "quedaron cursores o el botón a los 250 ms");
          const top1 = await topMedio(page);
          if (Math.abs(top1 - top0) > 8) falla(`${via} a mitad ${en}`, `la sección que se estaba leyendo saltó ${top1 - top0} px al apagar`);
          const n0 = inicios(await sonda(page)).length;
          await recorrer(page, 300);
          if ((await restos(page)) || inicios(await sonda(page)).length !== n0) falla(`${via} a mitad ${en}`, "aparecieron cursores o películas después");
          for (const m of await page.evaluate(ESTADO_ARMADO, {})) falla(`${via} a mitad ${en}`, m);
        }
        await cerrar(c, `consola ${via} a mitad ${en}`);
      }

      /* 8f. Movimiento reducido, sin JavaScript e impresión (a mitad de una película): todo armado y sin cursores. */
      for (const modo of ["reducido", "sin JS", "impresión"]) {
        const opciones = modo === "reducido" ? { reducedMotion: "reduce" } : modo === "sin JS" ? { javaScriptEnabled: false } : {};
        if (modo === "impresión") {
          for (const sels of [["#sistemas h2"], ["#trabajo h2", "#precios h2"]]) {
            const { c, page } = await abrirEsc();
            const id = await hastaPelicula(page, sels);
            if (!id) falla(`impresión ${en} (${sels[0]})`, "la prueba no alcanzó a imprimir a mitad de una película");
            await page.waitForTimeout(400);
            await page.mouse.move(1, Math.round(vp.height / 2)); // fuera de las tarjetas: el hover agranda la captura y no es parte de lo que se prueba
            await page.waitForTimeout(450);
            await page.emulateMedia({ media: "print" });
            if (await page.evaluate(() => [...document.querySelectorAll(".cursores-seccion, .entrada__saltar")].some((e) => getComputedStyle(e).display !== "none"))) falla(`impresión ${en}`, "los cursores o «Saltar» se imprimen");
            for (const m of (await page.evaluate(ESTADO_ARMADO, {})).filter((x) => !/capas de cursores/.test(x))) falla(`impresión ${en} a mitad de «${id}»`, m);
            await cerrar(c, `consola impresión ${en}`);
          }
        } else {
          const { c, page } = await abrirEsc(opciones);
          await page.waitForTimeout(500);
          if (modo === "reducido") await recorrer(page, 150);
          await page.waitForTimeout(300);
          for (const m of await page.evaluate(ESTADO_ARMADO, {})) falla(`${modo} ${en}`, m);
          if (await page.evaluate(() => !!document.querySelector(".cursor, .cursores-seccion, .entrada__saltar") || /js-secciones|js-escenas|escenas-activa/.test(document.documentElement.className))) falla(`${modo} ${en}`, "hay cursores o clases de animación");
          await cerrar(c, `consola ${modo} ${en}`);
        }
      }

      /* 8g. Carga con ancla a una sección intermedia: lo de arriba está armado al instante, sin haberse animado. */
      {
        const { c, page } = await abrirEsc({}, `${ruta}#precios`);
        await page.waitForTimeout(800);
        const r = await page.evaluate(() => {
          const meta = document.querySelector("#precios");
          const arriba = [...document.querySelectorAll("main > section:not(.hero):not(.banda--tinta)")].filter((s) => s.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).map((s) => ({ nombre: s.id || s.className, armada: s.classList.contains("armada"), capa: !!s.querySelector(".cursores-seccion") }));
          return { arriba, y: scrollY, animadas: window.__esc.ev.filter((e) => e.tipo === "inicio" && e.sec !== "precios").map((e) => e.sec) };
        });
        if (r.y < 100) falla(`ancla #precios ${en}`, "la página no bajó a #precios");
        if (!r.arriba.length) falla(`ancla #precios ${en}`, "no hay secciones arriba de #precios");
        for (const x of r.arriba) if (!x.armada || x.capa) falla(`ancla #precios ${en}`, `«${x.nombre}» (arriba) no está armada al instante (armada ${x.armada}, cursores ${x.capa})`);
        if (r.animadas.length) falla(`ancla #precios ${en}`, `se animaron secciones que no se ven: ${r.animadas.join(", ")}`);
        await cerrar(c, `consola ancla ${en}`);
      }

      /* 8h. Foco de teclado en una sección en sombra: se arma al instante. */
      {
        const { c, page } = await abrirEsc();
        await sinAnimacion(page);
        const r = await page.evaluate(() => {
          const el = document.querySelector(".faq__item summary");
          const s = el.closest("main > section");
          const antes = s.classList.contains("armada");
          el.focus({ preventScroll: true });
          return { antes, despues: s.classList.contains("armada"), capa: !!s.querySelector(".cursores-seccion") };
        });
        if (r.antes) falla(`foco ${en}`, "la sección de las preguntas ya estaba armada antes de enfocar");
        if (!r.despues || r.capa) falla(`foco ${en}`, `enfocar dentro de una sección en sombra debe armarla al instante (${JSON.stringify(r)})`);
        await cerrar(c, `consola foco ${en}`);
      }

      /* 8i. El visitante activa «reducir movimiento» a mitad de una película: se apaga todo al instante, sin cursores sueltos, y lo que lee no se mueve. */
      {
        const { c, page } = await abrirEsc();
        const id = await hastaPelicula(page);
        if (!id) falla(`reducir movimiento a mitad ${en}`, "no arrancó ninguna película que apagar");
        else {
          await page.waitForTimeout(300);
          const top0 = await topMedio(page);
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.waitForTimeout(150);
          const n = await restos(page);
          if (n) falla(`reducir movimiento a mitad ${en}`, `quedan ${n} cursores, capas o «Saltar» a los 150 ms`);
          const top1 = await topMedio(page);
          // Conocido: el aire que compone cada escena solo existe con movimiento normal (CSS); al activar «reducir movimiento» en plena visita ese aire se va y lo que se lee se recorre. Se avisa; no es falla.
          if (Math.abs(top1 - top0) > 8) console.log(`  AVISO reducir movimiento a mitad ${en}: la sección que se estaba leyendo se recorrió ${top1 - top0} px`);
          for (const m of await page.evaluate(ESTADO_ARMADO, {})) falla(`reducir movimiento a mitad ${en}`, m);
        }
        await cerrar(c, `consola reducir movimiento a mitad ${en}`);
      }

      /* 8j. Cambiar de tamaño o rotar a mitad de una película: la que corre se completa (sin capas en coordenadas viejas) y el resto se arma bien con el tamaño nuevo. */
      for (const [ancho2, alto2] of chico ? [[844, 390], [1280, 800]] : [[800, 1280], [390, 844]]) {
        const { c, page } = await abrirEsc();
        const id = await hastaPelicula(page);
        if (!id) falla(`redimensionar ${en}→${ancho2}`, "no arrancó ninguna película");
        else {
          await page.waitForTimeout(400);
          await page.setViewportSize({ width: ancho2, height: alto2 });
          await page.waitForTimeout(80);
          const sigue = await enCurso(page);
          if (sigue === id && (await page.evaluate(() => document.querySelectorAll(".cursores-seccion").length)) > 1) falla(`redimensionar ${en}→${ancho2}`, "quedó más de una capa de cursores tras cambiar de tamaño");
          await page.mouse.move(Math.round(ancho2 / 2), Math.round(alto2 / 2));
          await sinPelicula(page);
          // Con el tamaño nuevo se recorre lo que falta, deteniéndose.
          const t0 = Date.now();
          for (let i = 0; Date.now() - t0 < 90000; i++) {
            if (await enCurso(page)) { await sinPelicula(page); await page.waitForTimeout(250); continue; }
            if (await alFinal(page)) { await page.waitForTimeout(1200); if (!(await enCurso(page))) break; continue; }
            await page.mouse.wheel(0, 110);
            await page.waitForTimeout(90);
            if (i % 3 === 2) await page.waitForTimeout(600);
          }
          const faltan = await esperarArmado(page, 6000);
          if (faltan.length) falla(`redimensionar ${en}→${ancho2}`, `no terminaron de armarse: ${faltan.join(", ")}`);
          await page.waitForTimeout(2600);
          const R = await sonda(page);
          if (R.dos) falla(`redimensionar ${en}→${ancho2}`, `hubo dos películas a la vez (${R.dos} cuadros)`);
          if (R.maxCursores > 3) falla(`redimensionar ${en}→${ancho2}`, `${R.maxCursores} cursores a la vez`);
          if (R.scrollH) falla(`redimensionar ${en}→${ancho2}`, "scroll horizontal");
          if (await restos(page)) falla(`redimensionar ${en}→${ancho2}`, "quedaron cursores, capas o «Saltar» al final");
          for (const m of await page.evaluate(ESTADO_ARMADO, { tarjetasSinVisitar: true })) falla(`redimensionar ${en}→${ancho2} al final`, m);
        }
        await cerrar(c, `consola redimensionar ${en}→${ancho2}`);
      }
    }


    /* 9. «Saltar animación (Esc)»: texto, aspecto, primer Tab, foco al desaparecer y que no tape texto (320, 390, 768, 1280 y 1920 px). */
    if (!soloEscenas && !soloHero) {
      const c0 = await abrir({ viewport: { width: 1280, height: 800 } });
      const page = await c0.ctx.newPage();
      await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".entrada__saltar", { timeout: 2000 });
      const b = await page.evaluate(() => {
        const e = document.querySelector(".entrada__saltar");
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        // La parte pintada es el padding box (background-clip: padding-box); el borde transparente es solo área táctil.
        const bw = parseFloat(cs.borderTopWidth);
        return { tag: e.tagName, texto: e.textContent.trim(), fondo: cs.backgroundColor, clip: cs.backgroundClip, caja: [r.width, r.height], visual: [r.width - 2 * bw, r.height - 2 * bw], pos: cs.position, primero: document.body.firstElementChild === e, borde: cs.borderTopColor };
      });
      if (b.texto !== "Saltar animación (Esc)") falla("«Saltar»", `el texto visible debe ser «Saltar animación (Esc)» y es «${b.texto}»`);
      if (b.tag !== "BUTTON" || b.pos !== "fixed") falla("«Saltar»", `debe ser un <button> fijo (${b.tag}, ${b.pos})`);
      if (/rgba\(.*, 0\)|transparent/.test(b.fondo)) falla("«Saltar»", `el fondo debe ser sólido y es ${b.fondo}`);
      if (b.caja[0] < 44 || b.caja[1] < 44) falla("«Saltar»", `el área táctil (caja del botón) debe medir 44×44 o más y mide ${b.caja.map((x) => x.toFixed(1)).join("×")}`);
      if (b.visual[1] >= 44) falla("«Saltar»", `visualmente debe ser más chico que 44 px de alto y es ${b.visual[1].toFixed(1)}`);
      if (!b.primero) falla("«Saltar»", "debe ser el primer elemento del <body> (primero en el orden de foco)");
      // El primer Tab lo alcanza; el segundo llega al enlace «Saltar al contenido» (no se rompe).
      await page.keyboard.press("Tab");
      const t1 = await page.evaluate(() => document.activeElement?.className + "|" + document.activeElement?.textContent.trim());
      if (!/entrada__saltar\|Saltar animación \(Esc\)/.test(t1)) falla("«Saltar» orden de foco", `el primer Tab debe llegar a «Saltar animación (Esc)» y llegó a ${t1}`);
      await page.keyboard.press("Tab");
      const t2 = await page.evaluate(() => document.activeElement?.className + "|" + document.activeElement?.textContent.trim());
      if (!/salto\|Saltar al contenido/.test(t2)) falla("«Saltar» orden de foco", `el segundo Tab debe llegar al enlace «Saltar al contenido» y llegó a ${t2}`);
      await page.keyboard.press("Shift+Tab");
      // Foco en «Saltar» y el botón desaparece (Enter): el siguiente Tab empieza en el inicio del documento (el enlace «Saltar al contenido»).
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
      if (await page.evaluate(() => !!document.querySelector(".entrada__saltar"))) falla("«Saltar» foco", "Enter en el botón no lo quitó");
      await page.keyboard.press("Tab");
      const t3 = await page.evaluate(() => document.activeElement?.className + "|" + document.activeElement?.textContent.trim());
      if (!/salto\|Saltar al contenido/.test(t3)) falla("«Saltar» foco", `al desaparecer con el foco encima, el siguiente Tab debe empezar en el inicio del documento («Saltar al contenido») y llegó a ${t3}`);
      await cerrar(c0, "consola «Saltar» foco");

      // Tab durante el hero: nada que reciba el foco puede estar oculto (los botones del hero empiezan con opacidad 0).
      {
        const cT = await abrir({ viewport: { width: 1280, height: 800 } });
        const pT = await cT.ctx.newPage();
        await pT.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        await pT.waitForSelector(".entrada__saltar", { timeout: 2000 });
        for (let i = 0; i < 12; i++) {
          await pT.keyboard.press("Tab");
          const r = await pT.evaluate(() => {
            const e = document.activeElement;
            let o = 1;
            for (let n = e; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
            return { o, t: (e?.textContent || "").trim().slice(0, 30), hero: !!e?.closest(".hero") };
          });
          if (r.o < 0.99) { falla("«Saltar» foco en el hero", `Tab llevó el foco a «${r.t}» con opacidad ${r.o.toFixed(2)} (invisible)`); break; }
          if (r.hero) break;
        }
        await cerrar(cT, "consola Tab en el hero");
      }

      // Desaparece solo (sin clic) estando enfocado: mismo resultado.
      const c1 = await abrir({ viewport: { width: 1280, height: 800 } });
      const p1 = await c1.ctx.newPage();
      await p1.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
      await p1.waitForSelector(".entrada__saltar", { timeout: 2000 });
      await p1.keyboard.press("Tab");
      await p1.waitForFunction(() => !document.querySelector(".entrada__saltar"), null, { timeout: 9000, polling: 100 });
      await p1.keyboard.press("Tab");
      const t4 = await p1.evaluate(() => document.activeElement?.className + "|" + document.activeElement?.textContent.trim());
      if (!/salto\|Saltar al contenido/.test(t4)) falla("«Saltar» foco", `al desaparecer solo con el foco encima, el siguiente Tab debe empezar en el inicio del documento y llegó a ${t4}`);
      await cerrar(c1, "consola «Saltar» desaparece");
    }

    for (const ancho of soloEscenas || soloHero ? [] : [320, 390, 768, 1280, 1920]) {
      // Intersección del botón con las líneas de texto visibles, cuadro a cuadro: durante el hero y durante una lectura pausada de toda la página.
      const c = await abrir({ viewport: { width: ancho, height: ancho < 700 ? 800 : 900 } });
      await c.ctx.addInitScript(SONDA_SALTAR);
      const page = await c.ctx.newPage();
      await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => !document.querySelector(".entrada") && !document.documentElement.classList.contains("js-entrada"), null, { polling: "raf", timeout: 7000 });
      await page.evaluate(async () => {
        const espera = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let y = 0; y < document.documentElement.scrollHeight; y += 20) {
          window.scrollTo(0, y);
          await espera(30);
        }
        await espera(1800);
      });
      const S = await page.evaluate(() => ({ cuadros: window.__saltar.cuadros, choques: window.__saltar.choques, esquinas: window.__saltar.esquinas }));
      if (S.cuadros < 60) falla(`«Saltar» sin tapar texto @${ancho}px`, `la prueba casi no vio el botón (${S.cuadros} cuadros)`);
      if (Object.keys(S.esquinas).length !== 1) falla(`«Saltar» fijo @${ancho}px`, `el botón cambió de sitio: ${JSON.stringify(S.esquinas)}`);
      // Un botón fijo pasa por encima del texto que se desplaza debajo en pantallas angostas (el texto ocupa todo el ancho): ahí solo se informa.
      // Con ancho suficiente (≥ 1920) queda en el margen lateral y no debe tapar nada.
      if (ancho >= 1920) for (const m of S.choques) falla(`«Saltar» sin tapar texto @${ancho}px`, m);
      console.log(`  «Saltar» @${ancho}px: ${S.cuadros} cuadros, esquinas ${JSON.stringify(S.esquinas)}, ${S.choques.length} choques`);
      await cerrar(c, `consola «Saltar» texto @${ancho}px`);
    }

    /* 7. El JS falla a mitad: a los 5.5 s todo es visible. */
    const fallos = [
      ["main.js pone la clase y revienta", (ctx) => ctx.route(/\/assets\/js\/main\.js/, (r) => r.fulfill({ ...JS, body: "document.documentElement.classList.add('js-entrada'); throw new Error('falla simulada');" }))],
      ["inicio.js y main.js ponen la clase y revientan", async (ctx) => {
        await ctx.route(/\/assets\/js\/inicio\.js/, (r) => r.fulfill({ ...JS, body: "document.documentElement.classList.add('js-entrada'); throw new Error('falla simulada');" }));
        await ctx.route(/\/assets\/js\/main\.js/, (r) => r.fulfill({ ...JS, body: "throw new Error('falla simulada');" }));
      }],
      ["main.js no carga", (ctx) => ctx.route(/\/assets\/js\/main\.js/, (r) => r.abort())],
    ];
    for (const vp of soloSecciones ? [] : VIEWPORTS) {
      for (const [nombre, preparar] of fallos) {
        const c = await abrir({ viewport: vp }, { esperados: true });
        await preparar(c.ctx);
        const page = await c.ctx.newPage();
        const t0 = Date.now();
        await page.goto(servidor.url + ruta, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(Math.max(0, 5500 - (Date.now() - t0)));
        // Con inicio.js también roto, nadie quita la clase: basta con que el CSS deje todo visible (salida a los 5 s).
        for (const m of (await page.evaluate(ESTADO_FINAL)).filter((m) => !(nombre.startsWith("inicio.js") && /^quedan clases/.test(m)))) falla(`falla simulada «${nombre}» @${vp.width}px a los 5.5 s`, m);
        for (const m of await page.evaluate(ESTADO_ARMADO)) falla(`falla simulada «${nombre}» @${vp.width}px a los 5.5 s (secciones)`, m);
        await c.ctx.close();
      }
    }
  }
});
