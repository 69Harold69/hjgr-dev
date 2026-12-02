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
  addEventListener("DOMContentLoaded", () => {
    const s = document.getElementById("sistemas");
    if (!s) return;
    s.addEventListener("escena-inicio", (e) => window.__escenas.push({ id: e.detail.id, inicio: Math.round(performance.now()), y: Math.round(scrollY) }));
    s.addEventListener("escena-fin", (e) => window.__escenas.push({ id: e.detail.id, fin: Math.round(performance.now()), ms: e.detail.ms, natural: e.detail.natural, instantanea: !!e.detail.instantanea }));
  });
};

async function sonda(page) {
  return page.evaluate(() => window.__escenas);
}

/* Y (en la ventana) de un elemento. */
const yDe = (page, sel) => page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().top ?? 1e9, sel);

async function convertir(webm, mp4) {
  execFileSync("/usr/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "20", mp4]);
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
  await hasta("#sistemas h2", 300);
  await espera(5200); // acomoda + película (3.5 s)
  // Para salir de una escena el imán de proximidad pide un empujón mayor que una muesca de 110 px (con muescas sueltas la devuelve a su sitio): 220 px por paso.
  if (process.env.DEPURAR) console.log("antes de la lista", await page.evaluate(() => [scrollY, document.querySelector(".sistemas__titulo").getBoundingClientRect().top]));
  await rueda((await yDe(page, ".sistemas__titulo")) - 150, 220, 50);
  if (process.env.DEPURAR) console.log("después", await page.evaluate(() => [scrollY, document.querySelector(".sistemas__titulo").getBoundingClientRect().top]));
  await espera(5200);
  // Un poco más abajo: el resto sigue como antes.
  await rueda(1500, 220, 50);
  await espera(2500);
  // Hacia arriba: lo armado se queda armado.
  await rueda(-2700, 220, 50);
  await espera(2800);
  const log = await sonda(page);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  await convertir(path.join(dir, webm), path.join(salida, "escena-sistemas-escritorio.mp4"));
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
  // Un gesto táctil real (con inercia y su imán): distancia en px hacia abajo, velocidad moderada.
  const gesto = async (px, velocidad = 700) => {
    await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 600, yDistance: -px, speed: velocidad, gestureSourceType: "touch", preventFling: false });
  };
  const hasta = async (sel, objetivo, px = 220) => {
    for (let i = 0; i < 60; i++) {
      const y = await yDe(page, sel);
      if (y <= objetivo) break;
      const falta = y - objetivo;
      await gesto(Math.min(px, Math.max(60, falta)));
      await espera(260);
    }
  };
  await hasta("#sistemas h2", 260);
  await espera(4800); // etapas 1-3
  await gesto(520);
  await espera(600);
  await hasta(".proceso__etapa:nth-child(4)", 200, 160);
  await espera(4500); // etapas 4-6
  await gesto(560);
  await espera(600);
  await hasta(".sistemas__titulo", 220, 160);
  await espera(4500); // lista
  await gesto(700);
  await espera(1800);
  for (let i = 0; i < 6; i++) {
    await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 300, yDistance: 420, speed: 800, gestureSourceType: "touch" });
    await espera(500);
  }
  await espera(2500);
  const log = await sonda(page);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  await convertir(path.join(dir, webm), path.join(salida, "escena-sistemas-celular.mp4"));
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
