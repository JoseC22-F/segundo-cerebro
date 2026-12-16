/* ============ Historial de tareas ============ */
(function () {
  "use strict";
  const { h, claveHoy, leerTareas, estadoReal, seccionPorId, urlSeccion, cambiarEstado, eliminarTarea } = window.SC;
  const $ = (s, r = document) => r.querySelector(s);
  const NOMBRE = { hecha: "Completada", pendiente: "Pendiente", olvidada: "No completada" };
  let filtro = "todas";

  const fmtDia = (clave) => {
    const t = new Intl.DateTimeFormat("es", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(clave + "T12:00:00Z"));
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const fmtCorta = (clave) => new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(clave + "T12:00:00Z")).replace(".", "");

  function fila(t, hoy) {
    const sec = seccionPorId(t.seccion);
    const mk = (e, txt) => h("button", { type: "button", class: "btn-estado" + (t.real === e ? " activo" : ""), "data-e": e, "aria-pressed": String(t.real === e),
      title: e === "pendiente" && t.fecha < hoy ? "Dejar pendiente (pasa a hoy)" : txt, onclick: () => cambiarEstado(t.id, e) }, txt);
    return h("li", { class: `h-tarea ${t.real}` },
      h("i", { class: "estado", title: NOMBRE[t.real] }),
      h("div", { class: "h-info" },
        h("span", { class: "titulo" }, t.titulo),
        h("span", { class: "h-meta" },
          sec ? h("a", { href: urlSeccion(sec.id), target: "_blank", rel: "noopener" }, sec.nombre) : "",
          t.fechaOriginal ? ` · reprogramada desde el ${fmtCorta(t.fechaOriginal)}` : "",
          t.real === "olvidada" && t.estado === "pendiente" ? " · sin resolver" : "")),
      h("div", { class: "botones-estado h-botones" }, mk("hecha", "Completa"), mk("pendiente", "Pendiente"), mk("olvidada", "No completa")),
      h("button", { class: "borrar", type: "button", title: "Eliminar tarea", "aria-label": "Eliminar tarea", onclick: () => eliminarTarea(t.id) }, "×"));
  }

  function pintar() {
    const hoy = claveHoy();
    const todas = leerTareas().map((t) => ({ ...t, real: estadoReal(t, hoy) }));
    const n = (e) => todas.filter((t) => t.real === e).length;
    const pasadas = todas.filter((t) => t.fecha <= hoy && t.real !== "pendiente");
    const cumpl = pasadas.length ? Math.round((n("hecha") / Math.max(1, n("hecha") + n("olvidada"))) * 100) : null;

    $("#resumen-hist").replaceChildren(
      h("li", {}, `${todas.length} tarea${todas.length === 1 ? "" : "s"}`),
      h("li", {}, cumpl === null ? "Sin cumplimiento aún" : `${cumpl}% cumplimiento`));

    const opciones = [["todas", "Todas", todas.length], ["hecha", "Completadas", n("hecha")], ["pendiente", "Pendientes", n("pendiente")], ["olvidada", "No completadas", n("olvidada")]];
    $("#filtros-hist").replaceChildren(...opciones.map(([k, txt, c]) =>
      h("button", { type: "button", class: "filtro" + (filtro === k ? " activo" : ""), "data-f": k, "aria-pressed": String(filtro === k), onclick: () => { filtro = k; pintar(); } },
        h("i", { class: `d-${k}` }), `${txt} `, h("b", {}, String(c)))));

    const lista = todas.filter((t) => filtro === "todas" || t.real === filtro);
    const cont = $("#hist");
    if (!lista.length) {
      cont.replaceChildren(h("div", { class: "vidrio hist-vacio" }, todas.length ? "No hay tareas con este estado." : "Aún no hay tareas. Añádelas desde el panel «Tareas diarias»."));
      return;
    }
    const porDia = new Map();
    lista.sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.creada || 0) - (b.creada || 0))
      .forEach((t) => { if (!porDia.has(t.fecha)) porDia.set(t.fecha, []); porDia.get(t.fecha).push(t); });
    cont.replaceChildren(...[...porDia].map(([fecha, ts]) => {
      const hechas = ts.filter((t) => t.real === "hecha").length;
      const etiqueta = fecha === hoy ? "Hoy" : fecha > hoy ? "Próxima" : "";
      return h("section", { class: "dia-hist vidrio" },
        h("header", {}, h("h2", {}, fmtDia(fecha)), etiqueta ? h("span", { class: "marca-dia" }, etiqueta) : "", h("span", { class: "cuenta-dia" }, `${hechas}/${ts.length} completadas`)),
        h("ul", { class: "h-lista" }, ts.map((t) => fila(t, hoy))));
    }));
  }
  document.addEventListener("sc:tareas", pintar);
  document.addEventListener("sc:edicion", pintar);
  window.addEventListener("storage", (e) => { if (e.key === "sc_tareas") pintar(); });
  pintar();
})();
