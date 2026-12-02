/*
  grabar-hero: graba con Playwright (recordVideo) la ENTRADA del hero de la home (carga -> entrada completa -> 2 s quieto), sin tocar nada,
  contra el servidor local con la CSP de producción, y la convierte a MP4 H.264 liviano (< 4.5 MB).

  Uso:  node scripts/pruebas/grabar-hero.mjs [--que escritorio|celular|ambos] [--salida DIR]
  Por defecto escribe en /home/harold2003/Projects/pipeline-web/revision-hjgr/hero-<escritorio|celular>.mp4 (necesita ffmpeg).
  Imprime cuánto dura la entrada (de que main.js la toma a que el hero queda sin js-entrada), medido en la página.
*/
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { iniciarServidor, lanzarChromium, leerArgs } from "./lib/comun.mjs";

const a = leerArgs();
const que = a.que && a.que !== true ? String(a.que) : "ambos";
const salida = a.salida && a.salida !== true ? path.resolve(String(a.salida)) : "/home/harold2003/Projects/pipeline-web/revision-hjgr";
fs.mkdirSync(salida, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const SONDA = () => {
  window.__hero = { activa: null, fin: null };
  setInterval(() => {
    const c = document.documentElement.classList;
    const t = Math.round(performance.now());
    if (c.contains("entrada-activa") && window.__hero.activa === null) window.__hero.activa = t;
    if (window.__hero.activa !== null && !c.contains("js-entrada") && window.__hero.fin === null) window.__hero.fin = t;
  }, 20);
};

/* Si el JS llega a main.js más de 800 ms tarde, el sitio NO anima (decisión de siempre): ese intento no sirve y se repite (hasta 5 veces). */
async function grabar(nav, url, nombre, ctxOpts, ancho) {
  let r;
  for (let i = 0; i < 5; i++) {
    r = await grabarUna(nav, url, nombre, ctxOpts, ancho);
    if (r.activa !== null) break;
  }
  return r;
}

async function grabarUna(nav, url, nombre, ctxOpts, ancho) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hero-"));
  const ctx = await nav.newContext({ ...ctxOpts, recordVideo: { dir, size: ctxOpts.viewport } });
  const page = await ctx.newPage();
  await page.addInitScript(SONDA);
  await page.goto(url + "/", { waitUntil: "load" });
  await espera(6500); // entrada (<= 4 s) + 2 s quieto
  const log = await page.evaluate(() => window.__hero);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  execFileSync("/usr/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(dir, webm), "-vf", `fps=30,scale='min(${ancho},iw)':-2`, "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(salida, `hero-${nombre}.mp4`)]);
  return { ...log, duracion_ms: log.fin && log.activa ? log.fin - log.activa : null };
}

const srv = await iniciarServidor();
const nav = await lanzarChromium();
try {
  if (que === "escritorio" || que === "ambos") console.log("escritorio", JSON.stringify(await grabar(nav, srv.url, "escritorio", { viewport: { width: 1280, height: 800 } }, 1280)));
  if (que === "celular" || que === "ambos")
    console.log("celular", JSON.stringify(await grabar(nav, srv.url, "celular", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, 780)));
} finally {
  await nav.close();
  await srv.cerrar();
}
