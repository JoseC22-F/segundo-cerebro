/* ============ Literatura · tabla de libros ============ */
(function () {
  "use strict";
  const { h, store, editando } = window.SC;
  const $ = (s, r = document) => r.querySelector(s);

  const ESTADOS = { "completado": "Completado", "no-iniciado": "No iniciado", "en-progreso": "En progreso", "interrumpido": "Interrumpido" };
  const L = (id, icono, titulo, autor, estado, puntaje = 0) => ({ id, icono, titulo, autor, estado, puntaje, comentario: "" });
  const SEMILLA = [
    L("s01", "🌅", "Un mundo feliz", "Aldous Leonard Huxley", "interrumpido"),
    L("s02", "🤓", "1989", "George Orwell", "interrumpido"),
    L("s03", "🌎", "La vuelta al mundo en 80 días", "Julio Verne", "completado", 3),
    L("s04", "🌊", "20.00 leguas en viaje submarino", "Julio Verne", "no-iniciado"),
    L("s05", "🪖", "Las guerras de los mundos", "H.G. Wells", "no-iniciado"),
    L("s06", "🪖", "Las guerras que no debieron ser", "Miguel Mendoza Luna", "completado", 2),
    L("s07", "🙋🏻‍♂️", "El poder del ahora", "Eckhart Tolle", "completado", 3),
    L("s08", "😠", "Todo está jodido", "Mark Manson", "completado", 3),
    L("s09", "👶🏻", "La nieta del señor Linh", "Philippe Claudel", "completado", 3),
    L("s10", "📰", "El diario de Ana Frank", "Annelies Marie Frank", "interrumpido"),
    L("s11", "🧮", "La fórmula preferida del profesor", "Yoko Ogawa", "completado", 3),
    L("s12", "🤪", "La loca de la casa", "Rosa Montero", "interrumpido"),
    L("s13", "🐛", "Seda", "Alessandro Baricco", "completado", 3),
    L("s14", "➖", "Apuntes del subsuelo", "Fiodor Dostoyeski", "interrumpido"),
    L("s15", "❤️‍🔥", "El amor en los tiempos del cólera", "Gabriel Garcia Marquez", "completado", 3),
    L("s16", "😓", "Los miserables", "", "no-iniciado"),
    L("s17", "🧑‍🚒", "Farenheit 451", "", "en-progreso"),
    L("s18", "🐴", "La Odisea", "", "no-iniciado"),
  ];

  const colador = new Intl.Collator("es", { sensitivity: "base", numeric: true });
  const leer = () => store.get("sc_libros", null) || SEMILLA.map((x) => ({ ...x }));
  let libros = leer();
  const guardar = () => store.set("sc_libros", libros);
  // siempre ordenado por autor (sin autor al final), y por título dentro del mismo autor
  function ordenar() {
    libros.sort((a, b) => {
      if (!a.autor !== !b.autor) return a.autor ? -1 : 1;
      return colador.compare(a.autor, b.autor) || colador.compare(a.titulo, b.titulo);
    });
  }
  const huella = () => libros.map((l) => l.id).join("|");

  const cuerpo = $("#cuerpo-libros");

  function estrellas(libro, editable, alCambiar) {
    const cont = h("span", { class: "estrellas", role: "img", "aria-label": libro.puntaje ? `${libro.puntaje} de 5 estrellas` : "Sin calificación" });
    for (let i = 1; i <= 5; i++) {
      const on = i <= libro.puntaje ? " on" : "";
      if (editable) cont.append(h("button", { type: "button", class: "e" + on, "aria-label": `${i} estrella${i > 1 ? "s" : ""}`, onclick: () => { libro.puntaje = libro.puntaje === i ? 0 : i; guardar(); alCambiar(); } }, "★"));
      else cont.append(h("span", { class: "e" + on }, "★"));
    }
    return cont;
  }
  function autoAltura(t) { t.style.height = "auto"; t.style.height = Math.max(32, t.scrollHeight + 2) + "px"; }

  function fila(libro) {
    const ed = editando();
    const tr = h("tr", { "data-id": libro.id });
    // Título
    if (ed) {
      const emoji = h("input", { class: "campo emoji", value: libro.icono || "", maxlength: "8", "aria-label": "Icono", placeholder: "📖", oninput: (e) => { libro.icono = e.target.value; guardar(); } });
      const tit = h("input", { class: "campo", value: libro.titulo, placeholder: "Título del libro", "aria-label": "Título", oninput: (e) => { libro.titulo = e.target.value; guardar(); }, onchange: reordenarSiHaceFalta });
      tr.append(h("td", {}, h("div", { class: "titulo-celda" }, emoji, tit)));
      tr.append(h("td", {}, h("input", { class: "campo", value: libro.autor, placeholder: "Autor", "aria-label": "Autor", oninput: (e) => { libro.autor = e.target.value; guardar(); }, onchange: reordenarSiHaceFalta })));
    } else {
      tr.append(h("td", {}, h("div", { class: "titulo-celda" }, h("span", { class: "emoji texto-celda" }, libro.icono || ""), h("span", { class: "texto-celda titulo" }, libro.titulo || "Sin título"))));
      tr.append(h("td", {}, h("span", { class: "texto-celda" + (libro.autor ? "" : " vacio") }, libro.autor || "—")));
    }
    // Estado
    const pill = h("span", { class: `pill e-${libro.estado}` });
    if (ed) {
      const sel = h("select", { "aria-label": "Estado", onchange: (e) => { libro.estado = e.target.value; pill.className = `pill e-${libro.estado}`; guardar(); pintarConteo(); } },
        Object.entries(ESTADOS).map(([v, t]) => h("option", { value: v, selected: v === libro.estado ? "" : null }, t)));
      sel.value = libro.estado; pill.append(sel);
    } else pill.append(ESTADOS[libro.estado] || "");
    tr.append(h("td", {}, pill));
    // Calificación
    const tdN = h("td", {});
    const pintarN = () => { tdN.replaceChildren(libro.puntaje || ed ? estrellas(libro, ed, pintarN) : h("span", { class: "texto-celda vacio" }, "—")); };
    pintarN(); tr.append(tdN);
    // Aprendizaje
    if (ed) {
      const t = h("textarea", { class: "campo", rows: "1", placeholder: "Comentario…", "aria-label": "Aprendizaje", oninput: (e) => { libro.comentario = e.target.value; guardar(); autoAltura(e.target); } });
      t.value = libro.comentario || ""; tr.append(h("td", {}, t)); requestAnimationFrame(() => autoAltura(t));
    } else tr.append(h("td", {}, h("span", { class: "texto-celda" + (libro.comentario ? "" : " vacio") }, libro.comentario || "")));
    // Eliminar
    tr.append(h("td", { class: "c-acc" }, h("button", { type: "button", class: "btn-borrar", title: "Eliminar libro", "aria-label": `Eliminar ${libro.titulo || "libro"}`, onclick: () => {
      if (!window.confirm(`¿Eliminar «${libro.titulo || "este libro"}»?`)) return;
      libros = libros.filter((x) => x.id !== libro.id); guardar(); pintar();
    } }, "×")));
    return tr;
  }
  function reordenarSiHaceFalta() { const antes = huella(); ordenar(); if (huella() !== antes) pintar(); }

  function pintar() {
    ordenar();
    cuerpo.replaceChildren(...libros.map(fila));
    pintarConteo();
  }
  function pintarConteo() {
    const n = (e) => libros.filter((l) => l.estado === e).length;
    $("#conteo").replaceChildren(h("li", {}, `${libros.length} libros`),
      ...Object.entries(ESTADOS).map(([e, t]) => h("li", {}, h("i", { class: `e-${e}` }), `${n(e)} ${t.toLowerCase()}${n(e) === 1 ? "" : ""}`)));
  }

  $("#nuevo-libro").addEventListener("click", () => {
    if (!editando()) return;
    const nuevo = { id: "l" + Date.now().toString(36), icono: "📖", titulo: "", autor: "", estado: "no-iniciado", puntaje: 0, comentario: "" };
    libros.push(nuevo); guardar(); pintar();
    const inp = cuerpo.querySelector(`tr[data-id="${nuevo.id}"] input:not(.emoji)`); if (inp) { inp.focus(); inp.scrollIntoView({ block: "center", behavior: "smooth" }); }
  });
  document.addEventListener("sc:edicion", () => { libros = leer(); pintar(); });
  window.addEventListener("storage", (e) => { if (e.key === "sc_libros") { libros = leer(); pintar(); } });
  pintar();
})();
