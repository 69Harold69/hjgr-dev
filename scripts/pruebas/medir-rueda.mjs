/*
  medir-rueda: comprueba que el imán de las escenas NUNCA atrapa. Baja TODA la home con la rueda del mouse (4 ritmos, escritorio 1280x800) y con
  gestos táctiles por CDP (celular 390x844, 3 ritmos). Cada caso debe terminar en el final de la página (fin[0] === total) y con retrocesos: 0
  (el scroll nunca da un paso hacia arriba sin que el usuario lo haya pedido). También informa cuántas escenas quedaron armadas.
  Uso (desde scripts/pruebas/):  node medir-rueda.mjs [--ruta /] [--que escritorio|celular|ambos]
*/
import { iniciarServidor, lanzarChromium, leerArgs } from "./lib/comun.mjs";
const a = leerArgs();
const ruta = a.ruta && a.ruta !== true ? String(a.ruta) : "/";
const que = a.que && a.que !== true ? String(a.que) : "ambos";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await iniciarServidor();
const nav = await lanzarChromium();
const estado = () => document.documentElement.getAttribute("data-escena-en-curso");
const resumen = () => [
  Math.round(scrollY),
  [...document.querySelectorAll("[data-escenas]")].map((s) => (s.dataset.escenas || "").split(",").filter(Boolean).length).reduce((x, y) => x + y, 0),
  Math.round(document.querySelector(".frase").getBoundingClientRect().top),
];

if (que !== "celular") {
  /* [px por muesca, ms entre muescas, pausa (ms) al ver una película en curso (solo las 2 primeras veces)] */
  for (const [paso, cada, pausa] of [[110, 90, 0], [110, 250, 0], [60, 120, 0], [110, 90, 5000]]) {
    const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(srv.url + ruta, { waitUntil: "load" });
    await espera(4800);
    await page.mouse.move(640, 420);
    const ys = [];
    let atras = 0;
    let pausado = 0;
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let i = 0; i < 240; i++) {
      await page.mouse.wheel(0, paso);
      await espera(cada);
      const st = [await page.evaluate(() => Math.round(scrollY)), await page.evaluate(estado)];
      if (ys.length && st[0] < ys[ys.length - 1] - 2) atras++;
      ys.push(st[0]);
      if (pausa && st[1] && pausado < 2) {
        pausado++;
        await espera(pausa);
      }
      if (st[0] >= total - 2) break;
    }
    await espera(800);
    const fin = await page.evaluate(resumen);
    console.log(JSON.stringify({ dispositivo: "escritorio", paso, cada, pausa, muescas: ys.length, retrocesos: atras, total, fin, ok: fin[0] === total && atras === 0 }));
    await ctx.close();
  }
}

if (que !== "escritorio") {
  /* Gestos táctiles reales (toque, arrastre y suelta con la inercia del navegador) por CDP. [px por gesto, velocidad px/s, ms entre gestos] */
  for (const [px, vel, cada] of [[300, 900, 120], [220, 500, 400], [420, 1500, 60]]) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await page.goto(srv.url + ruta, { waitUntil: "load" });
    await espera(4800);
    const gesto = async (largo) => {
      const y0 = 770;
      const pasos = Math.max(3, Math.round(largo / ((vel * 16) / 1000)));
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: y0 }] });
      for (let i = 1; i <= pasos; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: y0 - (largo * i) / pasos }] });
        await espera(16);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    const ys = [];
    let atras = 0;
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let i = 0; i < 160; i++) {
      await gesto(px);
      await espera(cada);
      const y = await page.evaluate(() => Math.round(scrollY));
      if (ys.length && y < ys[ys.length - 1] - 2) atras++;
      ys.push(y);
      if (y >= total - 2) break;
    }
    await espera(900);
    const fin = await page.evaluate(resumen);
    console.log(JSON.stringify({ dispositivo: "celular", px, vel, cada, gestos: ys.length, retrocesos: atras, total, fin, ok: fin[0] === total && atras === 0 }));
    await ctx.close();
  }
}
await nav.close();
await srv.cerrar();
