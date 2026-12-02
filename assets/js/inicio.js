/*
 * inicio.js: decide, antes del primer pintado, si corre la entrada del hero (en CADA carga; no guarda nada: sin localStorage ni memoria de visitas).
 * Script clásico y mínimo en <head>. Si corre, pone la clase js-entrada en <html>; el CSS oculta SOLO lo que
 * la animación va a revelar. Respaldo: si a los 2.5 s main.js no tomó el control (no puso entrada-activa), se
 * quita la clase y los restos, con el estado final aplicado al instante (sin transiciones). Si main.js sí arrancó,
 * él mismo termina a los 3.9 s. El CSS tiene además su propia salida a los 2.5 s (se retira con entrada-activa),
 * por si este archivo o main.js fallaran.
 * También decide el armado de las secciones al hacer scroll (js-secciones, #31): sin movimiento reducido y con
 * animaciones e IntersectionObserver disponibles. Respaldo: si a los 4 s main.js no tomó el control (no puso
 * secciones-activa), se quita js-secciones y todo queda armado.
 * Escenas (#41): la clase js-escenas deja en «sombra» el texto de #sistemas, problemas, trabajo, cómo trabajo, precios, quién y el pie hasta que su
 * escena se arma (assets/js/escenas.js, cargado por main.js).
 * Mismas condiciones y mismo respaldo: si a los 4 s main.js no puso escenas-activa, se quita js-escenas y todo se ve.
 */
(function () {
  var html = document.documentElement;
  try {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && html.animate && "IntersectionObserver" in window) {
      setTimeout(function () {
        if (!html.classList.contains("secciones-activa")) html.classList.remove("js-secciones");
        if (!html.classList.contains("escenas-activa")) html.classList.remove("js-escenas");
      }, 4000);
      html.classList.add("js-secciones", "js-escenas");
    }
  } catch (e) {
    html.classList.remove("js-secciones", "js-escenas");
  }
  try {
    if (location.hash || window.scrollY > 0 || matchMedia("(prefers-reduced-motion: reduce)").matches || !html.animate) return;
    html.classList.add("js-entrada");
    html.setAttribute("data-entrada", String(Math.round(performance.now())));
    setTimeout(function () {
      if (html.classList.contains("entrada-activa")) return; // main.js ya dirige la entrada
      html.classList.add("entrada-fin"); // sin transiciones: el estado final se aplica de golpe
      html.classList.remove("js-entrada");
      html.removeAttribute("data-entrada");
      var restos = document.querySelectorAll(".entrada, .entrada__saltar");
      for (var i = 0; i < restos.length; i++) restos[i].remove();
      void html.offsetWidth;
      html.classList.remove("entrada-fin");
    }, 2500);
  } catch (e) {
    html.classList.remove("js-entrada");
  }
})();
