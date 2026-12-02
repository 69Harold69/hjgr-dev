/*
  grabar-escena: graba con Playwright (recordVideo) la escena «De la cotización a la entrega…» (#sistemas) con scroll REAL
  (rueda del mouse en escritorio; gestos táctiles por CDP en celular), contra el servidor local con la CSP de producción, y la convierte a MP4.

  Uso:  node scripts/pruebas/grabar-escena.mjs [--que escritorio|celular|ambos] [--salida DIR] [--ruta /]
  Por defecto escribe en /home/harold2003/Projects/pipeline-web/revision-hjgr/escena-sistemas-<escritorio|celular>.mp4
  (necesita ffmpeg). También imprime los instantes de arranque y fin de cada escena (medidos en la página).
*/
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { iniciarServidor, lanzarChromium, leerArgs } from "./lib/comun.mjs";

const a = leerArgs();
const que = a.que && a.que !== true ? String(a.que) : "ambos";
const salida = a.salida && a.salida !== true ? path.resolve(String(a.salida)) : "/home/harold2003/Projects/pipeline-web/revision-hjgr";
const ruta = a.ruta && a.ruta !== true ? String(a.ruta) : "/";
fs.mkdirSync(salida, { recursive: true });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* Sonda en la página: anota cuándo arranca y termina cada escena (eventos escena-inicio / escena-fin que dispara escenas.js). */
const SONDA = () => {
  window.__escenas = [];
  window.__muestras = []; // cada 100 ms: ¿hay botón «Saltar»?, ¿hay película en curso?
  let ultScroll = 0;
  addEventListener("scroll", () => (ultScroll = performance.now()), { passive: true });
  setInterval(() => window.__muestras.push([Math.round(performance.now()), !!document.querySelector(".entrada__saltar"), !!document.getElementById("sistemas")?.hasAttribute("data-escena-en-curso")]), 100);
  addEventListener("DOMContentLoaded", () => {
    const s = document.getElementById("sistemas");
    if (!s) return;
    s.addEventListener("escena-inicio", (e) => window.__escenas.push({ id: e.detail.id, inicio: Math.round(performance.now()), y: Math.round(scrollY), tras_scroll_ms: Math.round(performance.now() - ultScroll) }));
    s.addEventListener("escena-fin", (e) => window.__escenas.push({ id: e.detail.id, fin: Math.round(performance.now()), ms: e.detail.ms, natural: e.detail.natural, instantanea: !!e.detail.instantanea }));
  });
};

async function sonda(page) {
  return page.evaluate(() => {
    // «Saltar» tras cada fin de película: ¿sigue entre +1.7 s y +2.5 s (si no empezó otra)? Las demás secciones usan el motor viejo y también lo muestran.
    const m = window.__muestras;
    const colgado = [];
    window.__escenas.filter((e) => e.fin).forEach((e) => {
      const sig = window.__escenas.find((x) => x.inicio > e.fin);
      const ventana = m.filter(([t]) => t > e.fin + 1700 && t < Math.min(e.fin + 2500, sig ? sig.inicio : 1e12));
      colgado.push({ id: e.id, muestras: ventana.length, conSaltar: ventana.filter((v) => v[1]).length });
    });
    return { escenas: window.__escenas, saltarTrasFin: colgado };
  });
}

/* Y (en la ventana) de un elemento. */
const yDe = (page, sel) => page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().top ?? 1e9, sel);

/* Dónde deja el imán un ancla: scroll-padding-top + su scroll-margin-top (la escena queda compuesta/centrada). */
const destino = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    return (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 88) + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
  }, sel);

/* MP4 H.264 liviano (< 4.5 MB por video): 30 fps, ancho máximo `ancho` px y CRF alto (el texto sigue legible). */
async function convertir(webm, mp4, ancho) {
  execFileSync("/usr/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf", `fps=30,scale='min(${ancho},iw)':-2`, "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
}

async function grabarEscritorio(nav, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "esc-"));
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir, size: { width: 1280, height: 800 } } });
  const page = await ctx.newPage();
  await page.addInitScript(SONDA);
  await page.goto(url + ruta, { waitUntil: "load" });
  await espera(4800); // entrada del hero
  await page.mouse.move(640, 420);
  // Rueda en pasos pequeños y con ritmo humano (110 px cada ~90 ms). El imán es de proximidad: se suelta cerca de la escena y ella se acomoda.
  const rueda = async (px, paso = 110, cada = 90) => {
    for (let hecho = 0; hecho < px; hecho += paso) {
      await page.mouse.wheel(0, Math.sign(px) * Math.min(paso, Math.abs(px) - hecho));
      await espera(cada);
    }
  };
  const hasta = async (sel, objetivo) => rueda(Math.max(0, (await yDe(page, sel)) - objetivo)); // baja hasta que el elemento quede ~ en `objetivo` px
  await hasta("#sistemas h2", (await destino(page, "#sistemas h2")) + 70);
  await espera(5500); // acomoda + película (4 s)
  // Para salir de una escena el imán de proximidad pide un empujón mayor que una muesca de 110 px (con muescas sueltas la devuelve a su sitio): 220 px por paso.
  if (process.env.DEPURAR) console.log("antes de la lista", await page.evaluate(() => [scrollY, document.querySelector(".sistemas__titulo").getBoundingClientRect().top]));
  await rueda((await yDe(page, ".sistemas__titulo")) - ((await destino(page, ".sistemas__titulo")) + 70), 220, 50);
  if (process.env.DEPURAR) console.log("después", await page.evaluate(() => [scrollY, document.querySelector(".sistemas__titulo").getBoundingClientRect().top]));
  await espera(5200);
  // Un poco más abajo: el resto sigue como antes.
  await rueda(1500, 110, 100); // el resto de la página se arma como antes
  await espera(5000);
  // Hacia arriba: lo armado se queda armado.
  await rueda(-2700, 110, 70);
  await espera(4500);
  const log = await sonda(page);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  await convertir(path.join(dir, webm), path.join(salida, "escena-sistemas-escritorio.mp4"), 1280);
  return log;
}

async function grabarCelular(nav, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "esc-"));
  const ctx = await nav.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    recordVideo: { dir, size: { width: 390, height: 844 } },
  });
  const page = await ctx.newPage();
  await page.addInitScript(SONDA);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(url + ruta, { waitUntil: "load" });
  await espera(4800);
  // Un gesto táctil real (toque, arrastre y suelta, con la inercia del navegador y su imán), por CDP. Se usa Input.dispatchTouchEvent y no
  // Input.synthesizeScrollGesture porque en este Chromium sin pantalla esa llamada manda el toque pero no desplaza nada (se comprobó en una página en blanco).
  // px > 0 baja (el dedo sube); velocidad en px/s al soltar (moderada: ~900).
  const gesto = async (px, velocidad = 900) => {
    const dir = Math.sign(px);
    const largo = Math.min(Math.abs(px), 640);
    const y0 = dir > 0 ? 770 : 120;
    const cuadro = 16;
    const pasos = Math.max(3, Math.round(largo / ((velocidad * cuadro) / 1000)));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: y0 }] });
    for (let i = 1; i <= pasos; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: y0 - dir * (largo * i) / pasos }] });
      await espera(cuadro);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // Baja con gestos de hasta `max` px hasta dejar el elemento a `objetivo` px del borde de arriba (soltando cerca: el imán acomoda el resto).
  const hasta = async (sel, objetivo, max = 450) => {
    for (let i = 0; i < 14; i++) {
      const falta = (await yDe(page, sel)) - objetivo;
      if (falta <= 12) break;
      await gesto(Math.min(max, falta));
      await espera(300);
    }
  };
  await hasta("#sistemas h2", (await destino(page, "#sistemas h2")) + 50);
  await espera(4600); // título, entrada y las primeras etapas
  const ancla2 = "#sistemas .esc-ancla:not(h2)"; // primera etapa de la segunda escena (o el título de la lista si caben las seis)
  await hasta(ancla2, (await destino(page, ancla2)) + 40, 300);
  await espera(4500); // el resto de las etapas y la lista
  await gesto(500);
  await espera(2000);
  await gesto(500);
  await espera(2000);
  // Hacia arriba: lo armado se queda armado.
  for (let i = 0; i < 4; i++) {
    await gesto(-450);
    await espera(500);
  }
  await espera(2500);
  const log = await sonda(page);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  await convertir(path.join(dir, webm), path.join(salida, "escena-sistemas-celular.mp4"), 780);
  return log;
}

const srv = await iniciarServidor();
const nav = await lanzarChromium();
try {
  if (que === "escritorio" || que === "ambos") console.log("escritorio", JSON.stringify(await grabarEscritorio(nav, srv.url)));
  if (que === "celular" || que === "ambos") console.log("celular", JSON.stringify(await grabarCelular(nav, srv.url)));
} finally {
  await nav.close();
  await srv.cerrar();
}
