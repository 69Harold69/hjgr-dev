/*
  grabar-recorrido: graba con Playwright (recordVideo) un recorrido COMPLETO de la home, de arriba hasta el pie, con scroll REAL
  (rueda de 110 px en escritorio; gestos táctiles por CDP en celular), contra el servidor local con la CSP de producción, y lo convierte a MP4.
  Se detiene en cada escena lo suficiente para que corra su película y anota cuándo arranca y termina cada una (eventos escena-inicio / escena-fin).

  Uso:  node scripts/pruebas/grabar-recorrido.mjs [--que escritorio|celular|ambos] [--salida DIR] [--ruta /] [--prefijo v4-recorrido]
  Por defecto escribe en /home/harold2003/Projects/pipeline-web/revision-hjgr/v4/v4-recorrido-<escritorio|celular>.mp4 (necesita ffmpeg).
*/
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { iniciarServidor, lanzarChromium, leerArgs } from "./lib/comun.mjs";

const a = leerArgs();
const que = a.que && a.que !== true ? String(a.que) : "ambos";
const salida = a.salida && a.salida !== true ? path.resolve(String(a.salida)) : "/home/harold2003/Projects/pipeline-web/revision-hjgr/v4";
const ruta = a.ruta && a.ruta !== true ? String(a.ruta) : "/";
const prefijo = a.prefijo && a.prefijo !== true ? String(a.prefijo) : "v4-recorrido";
fs.mkdirSync(salida, { recursive: true });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* Sonda en la página: instantes de arranque y fin de cada escena (los eventos burbujean hasta document). */
const SONDA = () => {
  window.__escenas = [];
  let ultScroll = 0;
  addEventListener("scroll", () => (ultScroll = performance.now()), { passive: true });
  // Cada cuadro: ¿se encima la etiqueta de un cursor con la etiqueta o la flecha de otro? (cuenta cuadros y anota el peor)
  window.__roces = { cuadros: 0, ejemplos: [], porEscena: {} };
  const mira = () => {
    const cs = [...document.querySelectorAll(".cursores-seccion .cursor")].filter((c) => parseFloat(getComputedStyle(c).opacity) > 0.3);
    const caja = (el) => el.getBoundingClientRect();
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const a = [caja(cs[i].querySelector(".cursor__rol")), caja(cs[i].querySelector("svg"))];
        const b = [caja(cs[j].querySelector(".cursor__rol")), caja(cs[j].querySelector("svg"))];
        const choca = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
        if (choca(a[0], b[0]) || choca(a[0], b[1]) || choca(a[1], b[0])) {
          window.__roces.cuadros++;
          const en = document.documentElement.getAttribute("data-escena-en-curso") || "-";
          window.__roces.porEscena[en] = (window.__roces.porEscena[en] || 0) + 1;
          if (window.__roces.ejemplos.length < 6) window.__roces.ejemplos.push([Math.round(performance.now()), cs[i].className.split("--")[1], cs[j].className.split("--")[1]]);
        }
      }
    requestAnimationFrame(mira);
  };
  addEventListener("DOMContentLoaded", () => requestAnimationFrame(mira));
  addEventListener("DOMContentLoaded", () => {
    document.addEventListener("escena-inicio", (e) => window.__escenas.push({ id: e.detail.id, inicio: Math.round(performance.now()), y: Math.round(scrollY), tras_scroll_ms: Math.round(performance.now() - ultScroll) }));
    document.addEventListener("escena-fin", (e) => window.__escenas.push({ id: e.detail.id, fin: Math.round(performance.now()), ms: e.detail.ms, natural: e.detail.natural, instantanea: !!e.detail.instantanea }));
  });
};

/* Estado del recorrido: la próxima ancla que todavía atrae (escena sin armar), qué tan lejos está de su sitio y si hay una película en curso.
   La del pie no tiene ancla: «pendiente» sale de data-escenas de cada sección. */
const ESTADO = () => {
  const html = document.documentElement;
  const t = parseFloat(getComputedStyle(html).scrollPaddingTop) || 88;
  const anclas = [...document.querySelectorAll(".esc-ancla:not(.esc-libre)")];
  let sig = null;
  for (const el of anclas) {
    const q = el.getBoundingClientRect();
    const falta = q.top - (t + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0));
    if (falta > -40 && (!sig || falta < sig.falta)) sig = { falta: Math.round(falta), id: el.id || el.tagName };
  }
  const pie = document.querySelector("body > footer.pie");
  const pieSinArmar = pie && !pie.classList.contains("armada");
  return {
    enCurso: html.getAttribute("data-escena-en-curso"),
    sig,
    y: Math.round(scrollY),
    total: Math.round(html.scrollHeight - innerHeight),
    pieSinArmar: !!pieSinArmar,
    pieTop: pie ? Math.round(pie.getBoundingClientRect().top) : 1e9,
    alto: innerHeight,
  };
};

/* MP4 H.264 liviano (< 4.5 MB por video): `fps` cuadros por segundo, ancho máximo `ancho` px y CRF alto (el texto sigue legible). */
function convertir(webm, mp4, ancho, crf, fps) {
  execFileSync("/usr/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf", `fps=${fps},scale='min(${ancho},iw)':-2`, "-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
}

/* Espera a que el scroll deje de moverse (el scroll con rueda es suave y el imán lo acomoda después): sin esto se decidiría con una posición vieja. */
async function quieto(page) {
  let antes = -1;
  for (let i = 0; i < 30; i++) {
    const y = await page.evaluate(() => scrollY);
    if (y === antes) return;
    antes = y;
    await espera(130);
  }
}

/* Espera a que la película en curso termine (o a que arranque una, si está por arrancar) y deja un respiro para verla armada. */
async function dejarCorrer(page, respiro = 700) {
  let vista = false;
  for (let i = 0; i < 90; i++) {
    const e = await page.evaluate(ESTADO);
    if (e.enCurso) vista = true;
    else if (vista || i > 14) break; // 14 x 100 ms: ya debió arrancar (acomodar 100 ms + el imán)
    await espera(100);
  }
  await espera(respiro);
}

/* Recorre la página: avanza con `empuja(px)` hasta acercarse a la siguiente escena sin armar, se detiene y deja correr su película. */
async function recorrer(page, empuja, { cerca, paso }) {
  let esperas = 0;
  for (let vuelta = 0; vuelta < 160; vuelta++) {
    const e = await page.evaluate(ESTADO);
    if (process.env.DEPURAR) console.log(JSON.stringify(e));
    if (e.enCurso) {
      await dejarCorrer(page);
      continue;
    }
    const alFinal = e.y >= e.total - 2;
    if (alFinal) {
      if (e.pieSinArmar) await dejarCorrer(page, 1200);
      break;
    }
    const objetivo = e.sig ? e.sig.falta : e.pieSinArmar ? e.pieTop - e.alto + 120 : 1e5; // sin más escenas por delante: hasta el pie
    if (e.sig && Math.abs(e.sig.falta) <= cerca && esperas++ < 2) {
      await espera(250); // soltó cerca: el imán la acomoda y arranca sola
      await dejarCorrer(page);
      continue;
    }
    esperas = 0;
    await empuja(Math.max(paso, Math.min(objetivo - cerca, 1e5)));
    await quieto(page);
  }
}

async function grabarEscritorio(nav, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rec-"));
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir, size: { width: 1280, height: 800 } } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.addInitScript(SONDA);
  await page.goto(url + ruta, { waitUntil: "load" });
  await espera(4800); // entrada del hero
  await page.mouse.move(640, 420);
  // Rueda de 110 px por muesca, cada ~90 ms (ritmo humano). Se frena cerca de cada escena y la deja correr.
  const rueda = async (px) => {
    for (let hecho = 0; hecho < px; hecho += 110) {
      await page.mouse.wheel(0, Math.min(110, px - hecho));
      await espera(90);
    }
  };
  await recorrer(page, (px) => rueda(Math.min(px, 330)), { cerca: 100, paso: 110 });
  await espera(800);
  const log = await page.evaluate(() => window.__escenas);
  const roces = await page.evaluate(() => window.__roces);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  const mp4 = path.join(salida, `${prefijo}-escritorio.mp4`);
  convertir(path.join(dir, webm), mp4, 1280, Number(a.crf) || 30, 25);
  return { log, errores, mp4, roces };
}

async function grabarCelular(nav, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rec-"));
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, recordVideo: { dir, size: { width: 390, height: 844 } } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.addInitScript(SONDA);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(url + ruta, { waitUntil: "load" });
  await espera(4800);
  // Un gesto táctil real (toque, arrastre y suelta, con la inercia del navegador y su imán), por CDP con Input.dispatchTouchEvent.
  // px > 0 baja (el dedo sube); velocidad en px/s al soltar (moderada: ~900).
  const gesto = async (px, velocidad = 900) => {
    const dir = Math.sign(px);
    const largo = Math.min(Math.abs(px), 640);
    const y0 = dir > 0 ? 770 : 120;
    const cuadro = 16;
    const pasos = Math.max(3, Math.round(largo / ((velocidad * cuadro) / 1000)));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: y0 }] });
    for (let i = 1; i <= pasos; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: y0 - (dir * (largo * i)) / pasos }] });
      await espera(cuadro);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await espera(350);
  };
  await recorrer(page, (px) => gesto(Math.min(px, 420)), { cerca: 110, paso: 120 });
  await espera(800);
  const log = await page.evaluate(() => window.__escenas);
  const roces = await page.evaluate(() => window.__roces);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  const mp4 = path.join(salida, `${prefijo}-celular.mp4`);
  convertir(path.join(dir, webm), mp4, 780, Number(a.crf) || 30, 25);
  return { log, errores, mp4, roces };
}

const srv = await iniciarServidor();
const nav = await lanzarChromium();
try {
  for (const [nombre, fn] of [["escritorio", grabarEscritorio], ["celular", grabarCelular]]) {
    if (que !== "ambos" && que !== nombre) continue;
    const r = await fn(nav, srv.url);
    const resumen = r.log.filter((e) => e.fin !== undefined).map((e) => `${e.id}:${e.ms}ms${e.instantanea ? "(inst)" : ""}`).join("  ");
    console.log(nombre, "roces de cursores (cuadros)", r.roces.cuadros, JSON.stringify(r.roces.porEscena));
    console.log(nombre, "peso", (fs.statSync(r.mp4).size / 1e6).toFixed(2), "MB", "errores", JSON.stringify(r.errores));
    console.log("  ", resumen);
    if (process.env.DEPURAR) console.log(JSON.stringify(r.log));
    console.log("  ", JSON.stringify(r.log.filter((e) => e.inicio !== undefined).map((e) => [e.id, e.y, e.tras_scroll_ms])));
  }
} finally {
  await nav.close();
  await srv.cerrar();
}
