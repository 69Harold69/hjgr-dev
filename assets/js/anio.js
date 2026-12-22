/*
 * anio.js: el año del pie se pone solo. El HTML trae escrito un año (lo que se ve sin JavaScript); aquí se cambia por el año en curso
 * del visitante, solo si es mayor (un reloj atrasado nunca lo baja). Script clásico con defer, sin dependencias, en todas las páginas.
 */
(function () {
  try {
    var hoy = new Date().getFullYear();
    document.querySelectorAll("[data-anio]").forEach(function (el) {
      if (hoy > parseInt(el.textContent, 10)) el.textContent = String(hoy);
    });
  } catch (e) {
    /* se queda el año escrito en el HTML */
  }
})();
