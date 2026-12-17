/*
  grabar-carrusel: graba con Playwright (recordVideo) el carrusel de #trabajo con scroll REAL, contra el servidor local con la CSP de producción, y lo convierte
  a MP4 (necesita ffmpeg). Variante de grabar-recorrido.mjs.
  Recorrido: baja hasta #trabajo, espera a que se arme (2 s sin scroll para ver quedarse quietos los cursores), «Siguiente» dos veces (2.5 s entre cada una),
  «Anterior» una vez y sigue bajando; en la siguiente escena hace scroll justo al terminar (los cursores se desvanecen de inmediato).
  Escritorio 1280×800: clics de mouse en los botones. Celular 390×844: gestos táctiles horizontales por CDP sobre la pista (no hay clics).
  Uso:  node scripts/pruebas/grabar-carrusel.mjs [--que escritorio|celular|ambos] [--salida DIR] [--prefijo v5-carrusel]
  Por defecto escribe en /home/harold2003/Projects/pipeline-web/revision-hjgr/v5/v5-carrusel-<escritorio|celular>.mp4
*/
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { iniciarServidor, lanzarChromium, leerArgs } from "./lib/comun.mjs";

const a = leerArgs();
const que = a.que && a.que !== true ? String(a.que) : "ambos";
const salida = a.salida && a.salida !== true ? path.resolve(String(a.salida)) : "/home/harold2003/Projects/pipeline-web/revision-hjgr/v5";
const prefijo = a.prefijo && a.prefijo !== true ? String(a.prefijo) : "v5-carrusel";
fs.mkdirSync(salida, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const SONDA = () => {
  window.__ev = [];
  addEventListener("DOMContentLoaded", () => {
    document.addEventListener("escena-inicio", (e) => window.__ev.push([Math.round(performance.now()), "ini", e.detail.id]));
    document.addEventListener("escena-fin", (e) => window.__ev.push([Math.round(performance.now()), "fin", e.detail.id, e.detail.ms]));
  });
};
const enCurso = (page) => page.evaluate(() => document.documentElement.getAttribute("data-escena-en-curso"));
const estado = (page) => page.evaluate(() => ({ cuenta: document.querySelector(".carrusel__cuenta")?.textContent, y: Math.round(scrollY), pista: Math.round(document.querySelector(".carrusel__pista").scrollLeft), cursores: document.querySelectorAll(".cursores-seccion .cursor").length }));

function convertir(webm, mp4, ancho, crf, fps) {
  execFileSync("/usr/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf", `fps=${fps},scale='min(${ancho},iw)':-2`, "-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
}
async function quieto(page) {
  let antes = -1;
  for (let i = 0; i < 30; i++) {
    const y = await page.evaluate(() => scrollY);
    if (y === antes) return;
    antes = y;
    await espera(130);
  }
}
/* Baja con `baja(px)` hasta que `#sel h2` esté cerca de la barra y deja que el imán la acomode. */
async function llegarA(page, sel, baja) {
  for (let i = 0; i < 80; i++) {
    const top = await page.evaluate((s) => document.querySelector(s + " h2").getBoundingClientRect().top, sel);
    if (top < 200) break;
    await baja(Math.min(330, Math.max(110, top - 220)));
    await quieto(page);
  }
  await espera(300);
}
/* Espera a que arranque y termine la película de la escena en curso (máx. 6 s); devuelve cuándo terminó (ms de la página). */
async function esperarFin(page) {
  for (let i = 0; i < 20 && !(await enCurso(page)); i++) await espera(100);
  for (let i = 0; i < 80 && (await enCurso(page)); i++) await espera(100);
}

async function grabar(nav, url, esCel) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rec-"));
  const tam = esCel ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const ctx = await nav.newContext({ viewport: tam, recordVideo: { dir, size: tam }, ...(esCel ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.addInitScript(SONDA);
  const cdp = esCel ? await ctx.newCDPSession(page) : null;
  await page.goto(url + "/", { waitUntil: "load" });
  await espera(4800);
  const bitacora = [];
  const nota = async (txt) => bitacora.push([txt, JSON.stringify(await estado(page))]);

  // Mismos gestos que grabar-recorrido: rueda de 110 px en escritorio; arrastre táctil vertical por CDP en celular.
  const toque = async (x0, y0, x1, y1, ms) => {
    const pasos = Math.max(4, Math.round(ms / 16));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= pasos; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / pasos, y: y0 + ((y1 - y0) * i) / pasos }] });
      await espera(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await espera(350);
  };
  const baja = esCel
    ? async (px) => toque(195, 770, 195, 770 - Math.min(px, 420), Math.min(px, 420) / 0.9)
    : async (px) => {
        await page.mouse.move(640, 420);
        for (let h = 0; h < px; h += 110) {
          await page.mouse.wheel(0, Math.min(110, px - h));
          await espera(90);
        }
      };

  await llegarA(page, "#trabajo", baja);
  await esperarFin(page);
  await nota("escena 1 terminada");
  await espera(2200); // sin scroll: los cursores se quedan quietos 1 s y se desvanecen
  await nota("tras 2.2 s sin scroll");

  const pasa = async (dir) => {
    if (!esCel) {
      await page.click(dir > 0 ? "text=Siguiente" : "text=Anterior");
    } else {
      const q = await page.evaluate(() => { const r = document.querySelector(".carrusel__pista").getBoundingClientRect(); return { y: Math.round(r.top + r.height * 0.45) }; });
      // el dedo arrastra la pista: hacia la izquierda avanza, hacia la derecha retrocede (gesto ágil con velocidad al soltar)
      await toque(dir > 0 ? 330 : 60, q.y, dir > 0 ? 60 : 330, q.y, 220);
    }
  };
  await pasa(1);
  await espera(2500);
  await nota("tras 1.º avanzar");
  await pasa(1);
  await espera(2500);
  await nota("tras 2.º avanzar");
  await pasa(-1);
  await espera(2500);
  await nota("tras retroceder");

  // Sigue bajando hasta la siguiente escena (cómo trabajo), la deja correr y hace scroll justo al terminar: sus cursores se van de inmediato.
  for (let i = 0; i < 40 && !(await enCurso(page)); i++) {
    await baja(110);
    await quieto(page);
    const top = await page.evaluate(() => document.querySelector("#como-trabajo h2").getBoundingClientRect().top);
    if (top < 220) break;
  }
  await esperarFin(page);
  await espera(250);
  await baja(330);
  await espera(1200);
  await nota("tras scroll enseguida");

  const ev = await page.evaluate(() => window.__ev);
  await ctx.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  const mp4 = path.join(salida, `${prefijo}-${esCel ? "celular" : "escritorio"}.mp4`);
  convertir(path.join(dir, webm), mp4, esCel ? 780 : 1280, Number(a.crf) || 30, 25);
  return { mp4, errores, ev, bitacora };
}

const srv = await iniciarServidor();
const nav = await lanzarChromium();
try {
  for (const [nombre, esCel] of [["escritorio", false], ["celular", true]]) {
    if (que !== "ambos" && que !== nombre) continue;
    const r = await grabar(nav, srv.url, esCel);
    console.log(nombre, "peso", (fs.statSync(r.mp4).size / 1e6).toFixed(2), "MB", "errores", JSON.stringify(r.errores));
    r.bitacora.forEach(([t, e]) => console.log("  ", t, e));
    console.log("   escenas", JSON.stringify(r.ev.filter((e) => /trabajo|como/.test(e[2]))));
  }
} finally {
  await nav.close();
  await srv.cerrar();
}
