/*
  escenas-comprobar: comprobaciones cortas de las escenas (#41) con capturas.
    1. Sin errores de consola ni de página (CSP incluida) en /, /vidrierias/ y /privacidad/ (en / y /vidrierias/ tras recorrer toda la página).
    2. prefers-reduced-motion: todo armado, sin sombra (opacidad 1), sin imán, sin capa de cursores.
    3. Sin JavaScript: todo visible (opacidad 1) y sin imán.
    4. Foco de teclado dentro de una sección la completa al instante; un enlace sigue siendo clicable DURANTE una película (nada lo tapa).
    5. «Saltar» / Escape completan todo y el botón no se queda colgado.
  Uso (desde scripts/pruebas/):  node escenas-comprobar.mjs [--raiz DIR] [--salida DIR]
  Las capturas van a DIR (por defecto, scripts/pruebas/salida/escenas-comprobar).
  Si el sitio no tiene escenas (p. ej. fixtures/bueno, sin assets/js/escenas.js), no hay nada que probar.
*/
import fs from "node:fs";
import path from "node:path";
import { iniciarServidor, lanzarChromium, leerArgs, raizDe, salir } from "./lib/comun.mjs";

const a = leerArgs();
const raiz = raizDe(a);
if (!fs.existsSync(path.join(raiz, "assets/js/escenas.js"))) salir(0, `OK [escenas] ${raiz} no tiene escenas: nada que probar`);
const salida = path.resolve(a.salida && a.salida !== true ? String(a.salida) : "salida/escenas-comprobar");
fs.mkdirSync(salida, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await iniciarServidor({ raiz });
const nav = await lanzarChromium();
const resultado = [];
const ok = (nombre, bien, detalle = "") => {
  resultado.push({ nombre, bien, detalle });
  console.log(`${bien ? "OK  " : "FALLA"} ${nombre}${detalle ? " — " + detalle : ""}`);
};

/* Texto de las secciones convertidas: todo debe verse a plena tinta (opacidad efectiva 1). */
const SEL_TEXTO = 'main > section[aria-labelledby="problemas-titulo"], #trabajo, #como-trabajo, #precios, #quien, body > footer.pie';
const opacidades = (SEL_TEXTO) =>
  [...document.querySelectorAll("*")]
    .filter((e) => e.closest(SEL_TEXTO) && /^(H2|H3|P|SUMMARY|TH|TD|A)$/.test(e.tagName) && e.textContent.trim() && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0)
    .map((e) => {
      let o = 1;
      for (let n = e; n && n !== document.documentElement; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
      return [e.tagName + "." + (e.className || e.textContent.trim().slice(0, 18)), +o.toFixed(2)];
    })
    .filter(([, o]) => o < 0.99);

/* 1. Consola */
for (const ruta of ["/", "/vidrierias/", "/privacidad/"]) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.goto(srv.url + ruta, { waitUntil: "load" });
  await espera(4800);
  await page.mouse.move(640, 420);
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0, i = 0; y < total && i < 200; i++) {
    await page.mouse.wheel(0, 110);
    await espera(90);
    if (i % 5 === 4) await espera(900); // pausas para que corran las películas
    y = await page.evaluate(() => scrollY);
  }
  await espera(4500);
  const escenas = await page.evaluate(() => [...document.querySelectorAll("[data-escenas]")].map((s) => s.dataset.escenas).join(" | "));
  ok(`consola limpia en ${ruta}`, errores.length === 0, errores.length ? errores.join(" / ") : ruta === "/privacidad/" ? "sin escenas" : `escenas: ${escenas}`);
  await ctx.close();
}

/* 2. prefers-reduced-motion */
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(srv.url + "/", { waitUntil: "load" });
  await espera(1500);
  const r = await page.evaluate(() => ({
    clases: document.documentElement.className,
    snap: getComputedStyle(document.documentElement).scrollSnapType,
    capas: document.querySelectorAll(".cursores-seccion, .cursor, .entrada").length,
    mascaras: [...document.querySelectorAll(".captura__img, .foto__img")].map((e) => getComputedStyle(e).maskImage),
  }));
  const tenues = await page.evaluate(opacidades, SEL_TEXTO);
  await page.screenshot({ path: path.join(salida, "movimiento-reducido.png"), fullPage: true });
  ok("movimiento reducido: sin clases de animación, sin imán, sin cursores", !/js-(escenas|secciones|entrada)/.test(r.clases) && r.snap === "none" && r.capas === 0, `clases="${r.clases}" snap=${r.snap}`);
  ok("movimiento reducido: todo el texto a plena tinta y sin máscara en las imágenes", tenues.length === 0 && r.mascaras.every((m) => m === "none"), tenues.slice(0, 4).join(",") + " " + r.mascaras.join(","));
  await ctx.close();
}

/* 3. Sin JavaScript */
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(srv.url + "/", { waitUntil: "load" });
  await espera(800);
  const r = await page.evaluate(() => ({ clases: document.documentElement.className, snap: getComputedStyle(document.documentElement).scrollSnapType }));
  const tenues = await page.evaluate(opacidades, SEL_TEXTO).catch(() => []);
  await page.screenshot({ path: path.join(salida, "sin-js.png"), fullPage: true });
  ok("sin JavaScript: sin clases, sin imán y todo visible", !/js-/.test(r.clases) && r.snap === "none", `clases="${r.clases}"`);
  ok("sin JavaScript: texto a plena tinta", tenues.length === 0, tenues.slice(0, 4).join(","));
  await ctx.close();
}

/* 4. Foco y enlaces durante la película */
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(srv.url + "/", { waitUntil: "load" });
  await espera(4800);
  await page.mouse.move(640, 420);
  // Lleva #trabajo a su sitio y, con la película corriendo, comprueba que el enlace de la primera tarjeta recibe el clic (nada lo tapa).
  await page.evaluate(() => document.querySelector("#trabajo h2").scrollIntoView({ block: "start" }));
  await espera(300);
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"))); i++) await espera(100);
  const en = await page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"));
  const tapado = await page.evaluate(() => {
    const el = document.querySelector("#trabajo .enlace-accion");
    const q = el.getBoundingClientRect();
    const x = q.left + q.width / 2;
    const y = Math.min(q.top + q.height / 2, innerHeight - 4);
    const arriba = document.elementFromPoint(x, y);
    return { visible: q.top < innerHeight, golpea: arriba === el || el.contains(arriba) || (arriba && arriba.closest("a") === el), tag: arriba ? arriba.tagName + "." + arriba.className : null };
  });
  ok("durante la película el enlace de una tarjeta recibe el clic", !!en && (tapado.golpea || !tapado.visible), `en curso=${en} ${JSON.stringify(tapado)}`);
  await page.screenshot({ path: path.join(salida, "durante-pelicula.png") });
  // Foco de teclado en un enlace de la sección: la completa al instante (las tarjetas 2 y 3 del carrusel se arman al entrar, no con este foco).
  await page.focus("#trabajo .enlace-accion");
  await espera(150);
  const t = await page.evaluate(() => ({ armada: document.querySelector("#trabajo").classList.contains("armada"), enCurso: document.documentElement.getAttribute("data-escena-en-curso") }));
  const tenues = await page.evaluate(() => [...document.querySelectorAll("#trabajo h2, #trabajo li:first-child h3, #trabajo li:first-child p, #trabajo li:first-child .enlace-accion")].filter((e) => parseFloat(getComputedStyle(e).opacity) < 0.99).length);
  ok("el foco de teclado completa la sección al instante", t.armada && !t.enCurso && tenues === 0, JSON.stringify(t) + ` tenues=${tenues}`);
  await ctx.close();
}

/* 5. Saltar / Escape */
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(srv.url + "/", { waitUntil: "load" });
  await espera(4800);
  await page.mouse.move(640, 420);
  await page.evaluate(() => document.querySelector("#precios h2").scrollIntoView({ block: "start" }));
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"))); i++) await espera(100);
  await espera(800);
  await page.keyboard.press("Escape");
  await espera(300);
  const r = await page.evaluate(() => ({ clases: document.documentElement.className, enCurso: document.documentElement.getAttribute("data-escena-en-curso"), saltar: !!document.querySelector(".entrada__saltar"), capas: document.querySelectorAll(".cursores-seccion").length }));
  await espera(2200);
  const saltar2 = await page.evaluate(() => !!document.querySelector(".entrada__saltar"));
  const tenues = await page.evaluate(opacidades, SEL_TEXTO);
  await page.screenshot({ path: path.join(salida, "tras-escape.png"), fullPage: true });
  ok("Escape: todo armado, sin cursores ni imán y el botón se va", !r.enCurso && r.capas === 0 && !/escenas-activa|js-escenas/.test(r.clases) && !saltar2 && tenues.length === 0, JSON.stringify(r) + ` saltar@2.5s=${saltar2} tenues=${tenues.length}`);
  await ctx.close();
}

/* 6. Subir no vuelve a animar y rotar a mitad completa lo que corre */
{
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.addInitScript(() => {
    window.__ini = 0;
    addEventListener("DOMContentLoaded", () => document.addEventListener("escena-inicio", () => window.__ini++));
  });
  await page.goto(srv.url + "/", { waitUntil: "load" });
  await espera(4800);
  await page.mouse.move(640, 420);
  await page.evaluate(() => document.querySelector("#precios h2").scrollIntoView({ block: "start" }));
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"))); i++) await espera(100);
  const antes = await page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"));
  await page.setViewportSize({ width: 390, height: 844 }); // «rotar» con una película en curso
  await espera(1200);
  const tras = await page.evaluate(() => ({ enCurso: document.documentElement.getAttribute("data-escena-en-curso"), capas: document.querySelectorAll(".cursores-seccion").length }));
  ok("rotar con una película en curso la completa y no deja capas", !!antes && (!tras.enCurso || tras.enCurso !== antes) && errores.length === 0, `antes=${antes} despues=${JSON.stringify(tras)} errores=${errores.length}`);
  // Se deja correr el resto y se sube al inicio: no debe arrancar ninguna película nueva ni quedar nada en sombra por encima.
  await espera(4500);
  const ini0 = await page.evaluate(() => window.__ini);
  await page.evaluate(() => window.scrollTo(0, 0));
  await espera(1500);
  const ini1 = await page.evaluate(() => window.__ini);
  const arribaTenue = await page.evaluate(() => [...document.querySelectorAll('main > section[aria-labelledby="problemas-titulo"] :is(h2,p,.enlace-accion), #sistemas :is(h2,p)')].filter((e) => parseFloat(getComputedStyle(e).opacity) < 0.99).length);
  ok("al subir lo armado se queda armado y no arranca otra película", ini1 === ini0 && arribaTenue === 0, `peliculas ${ini0}->${ini1}, tenues arriba=${arribaTenue}`);
  await page.screenshot({ path: path.join(salida, "tras-rotar-y-subir.png"), fullPage: true });
  await ctx.close();
}

await nav.close();
await srv.cerrar();
const fallas = resultado.filter((r) => !r.bien);
console.log(fallas.length ? `\n${fallas.length} comprobación(es) fallaron` : "\nTodas las comprobaciones pasan");
process.exit(fallas.length ? 1 : 0);
