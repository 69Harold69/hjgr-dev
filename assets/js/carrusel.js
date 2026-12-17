/*
 * carrusel.js: controles del carrusel de #trabajo (prototipo). La base es solo CSS (pista con imán horizontal); este archivo añade, solo con JavaScript,
 * los botones «Anterior» / «Siguiente» y el contador «01 / 03», y avisa a escenas.js cuando una tarjeta entra (evento `carrusel-tarjeta` en document).
 *
 *  - Con botones el desplazamiento lo anima este archivo (450 ms, ease-out) mientras la película de escenas.js corre su cursor «arrastra»; si nadie toma
 *    el aviso (movimiento reducido, «Saltar», tarjeta ya armada) se desplaza con scrollTo y listo.
 *  - Con dedo, rueda, trackpad o teclado el imán asienta la pista; al asentarse en otra tarjeta se avisa igual (la película se arma sin mover la pista).
 *  - El scroll horizontal de la pista no sube hasta window: no dispara ni cancela escenas.
 * Todo vive en memoria; no se guarda nada.
 */
const html = document.documentElement;
const pista = document.querySelector(".carrusel__pista");
const mandos = document.querySelector(".carrusel__mandos");
const reducido = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MS = 450;

function iniciar() {
  const tarjetas = [...pista.children];
  const n = tarjetas.length;
  const dos = (i) => String(i).padStart(2, "0");

  const cuenta = document.createElement("p");
  cuenta.className = "carrusel__cuenta";
  const visible = document.createElement("span");
  visible.setAttribute("aria-hidden", "true");
  const lector = document.createElement("span");
  lector.className = "solo-lectores";
  lector.setAttribute("role", "status");
  cuenta.append(visible, lector);
  const botones = document.createElement("div");
  botones.className = "carrusel__botones";
  botones.setAttribute("role", "group");
  botones.setAttribute("aria-label", "Cambiar de trabajo"); // el contexto va en el grupo: el nombre de cada botón es su texto visible
  const boton = (texto) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "boton boton--secundario carrusel__boton";
    b.textContent = texto;
    return b;
  };
  const ant = boton("Anterior");
  const sig = boton("Siguiente");
  botones.append(ant, sig);
  mandos.append(cuenta, botones);

  const holgura = () => parseFloat(getComputedStyle(pista).scrollPaddingLeft) || 0;
  const maximo = () => Math.max(0, pista.scrollWidth - pista.clientWidth);
  const pos = (i) => clamp(tarjetas[i].getBoundingClientRect().left - pista.getBoundingClientRect().left + pista.scrollLeft - holgura(), 0, maximo());
  const actual = () => {
    let mejor = 0;
    let d = Infinity;
    for (let i = 0; i < n; i++) {
      const x = Math.abs(pista.scrollLeft - pos(i));
      if (x < d) {
        d = x;
        mejor = i;
      }
    }
    return mejor;
  };

  let mostrado = -1;
  const pinta = () => {
    const i = actual();
    if (i === mostrado) return;
    mostrado = i;
    visible.textContent = `${dos(i + 1)} / ${dos(n)}`;
    lector.textContent = `Trabajo ${i + 1} de ${n}`;
    for (const [b, off, otro] of [[ant, i === 0, sig], [sig, i === n - 1, ant]]) {
      if (off && document.activeElement === b) otro.focus({ preventScroll: true }); // el foco no se pierde al deshabilitarse el botón pulsado
      b.disabled = off;
    }
  };

  let animando = false;
  let raf = 0;
  let asentada = actual();
  const avisa = (i, desde, hacia, dir) => {
    const detalle = { li: tarjetas[i], indice: i, dir, pista, desde, hacia, tomado: false };
    if (html.classList.contains("js-escenas") && !reducido.matches) document.dispatchEvent(new CustomEvent("carrusel-tarjeta", { detail: detalle }));
    return detalle;
  };
  const fin = (i) => {
    cancelAnimationFrame(raf);
    animando = false;
    pista.classList.remove("carrusel__pista--libre");
    asentada = i;
    pinta();
  };
  function ir(i) {
    i = clamp(i, 0, n - 1);
    const desde = pista.scrollLeft;
    const hacia = pos(i);
    if (Math.abs(hacia - desde) < 2) return;
    cancelAnimationFrame(raf);
    pista.classList.add("carrusel__pista--libre"); // sin imán mientras se anima (y mientras escenas.js mide el destino)
    animando = true;
    const d = avisa(i, desde, hacia, hacia > desde ? 1 : -1);
    if (!d.tomado) {
      pista.classList.remove("carrusel__pista--libre");
      animando = false;
      asentada = i;
      pista.scrollTo({ left: hacia, behavior: reducido.matches ? "auto" : "smooth" });
      return;
    }
    const t0 = performance.now();
    const paso = (ahora) => {
      const k = clamp((ahora - t0) / MS, 0, 1);
      pista.scrollLeft = desde + (hacia - desde) * (1 - (1 - k) ** 3);
      if (k < 1) raf = requestAnimationFrame(paso);
      else {
        pista.scrollLeft = hacia;
        fin(i);
      }
    };
    raf = requestAnimationFrame(paso);
  }

  ant.addEventListener("click", () => ir(actual() - 1));
  sig.addEventListener("click", () => ir(actual() + 1));

  // Asentarse en otra tarjeta (dedo, rueda, teclado): scrollend o, sin él, 140 ms sin movimiento.
  let quieto = 0;
  const asienta = () => {
    if (animando) return;
    const i = actual();
    if (i === asentada) return;
    const dir = i > asentada ? 1 : -1;
    asentada = i;
    const x = pista.scrollLeft;
    avisa(i, x, x, dir);
  };
  let marco = 0;
  pista.addEventListener(
    "scroll",
    () => {
      if (!marco) marco = requestAnimationFrame(() => ((marco = 0), pinta()));
      if (!("onscrollend" in window)) {
        clearTimeout(quieto);
        quieto = setTimeout(asienta, 140);
      }
    },
    { passive: true },
  );
  pista.addEventListener("scrollend", asienta);
  addEventListener("resize", pinta);
  pinta();
}

if (pista && mandos && pista.children.length > 1) iniciar();
