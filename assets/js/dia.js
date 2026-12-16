/* ============ Al terminar el día · meses, reflexión y hechos relevantes ============ */
(function () {
  "use strict";
  const { h, store, editando } = window.SC;
  const $ = (s, r = document) => r.querySelector(s);
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const INICIO = { a: 2026, m: 11 };                 // diciembre de 2026 (mes 11 en base 0)
  const CLAVE = "sc_dia";                             // { "2026-12": { r: "reflexión", d: { "1": "texto" } } }
  let datos = store.get(CLAVE, {}) || {};
  let extra = store.get("sc_dia_extra", 0) || 0;     // bloques de 12 meses añadidos

  const nombreMes = new Intl.DateTimeFormat("es", { timeZone: "UTC", month: "long" });
  const nombreSem = new Intl.DateTimeFormat("es", { timeZone: "UTC", weekday: "short" });
  const clave = (a, m) => `${a}-${String(m + 1).padStart(2, "0")}`;
  const mesDe = (i) => { const t = INICIO.m + i; return { a: INICIO.a + Math.floor(t / 12), m: t % 12 }; };
  const indiceDe = (k) => { const [a, m] = k.split("-").map(Number); return (a - INICIO.a) * 12 + (m - 1 - INICIO.m); };

  let guardarT = null;
  function guardarPronto() { clearTimeout(guardarT); guardarT = setTimeout(() => store.set(CLAVE, datos), 250); }
  const registro = (k) => (datos[k] = datos[k] || { r: "", d: {} });
  function autoAltura(t) { t.style.height = "auto"; t.style.height = Math.max(t.classList.contains("reflexion-t") ? 66 : 32, t.scrollHeight + 2) + "px"; }
  const camposEditables = () => document.querySelectorAll(".campo[data-edit]");
  function aplicarEdicion() {
    const ed = editando();
    camposEditables().forEach((t) => {
      t.readOnly = !ed;
      t.placeholder = ed ? t.dataset.ph : (t.dataset.vacio || "");
    });
  }

  function crearMes(i) {
    const { a, m } = mesDe(i), k = clave(a, m);
    const dias = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
    const reg = datos[k] || { r: "", d: {} };

    const refl = h("textarea", { class: "campo reflexion-t", rows: "3", "data-edit": "", "data-ph": "Escribe tu reflexión del mes…", "data-vacio": "Sin reflexión", "aria-label": `Reflexión de ${nombreMes.format(new Date(Date.UTC(a, m, 1)))} ${a}`,
      oninput: (e) => { registro(k).r = e.target.value; guardarPronto(); autoAltura(e.target); } });
    refl.value = reg.r || "";

    const cuenta = h("span", { class: "cuenta" });
    const contar = () => { const n = Object.values((datos[k] || { d: {} }).d).filter((v) => v && v.trim()).length; cuenta.textContent = `${n} de ${dias} días`; };

    const lista = h("ul", { class: "dias" });
    let armada = false;
    function armar() {
      if (armada) return; armada = true;
      for (let d = 1; d <= dias; d++) {
        const f = new Date(Date.UTC(a, m, d));
        const t = h("textarea", { class: "campo", rows: "1", "data-edit": "", "data-ph": "Hecho relevante del día…", "data-vacio": "", "aria-label": `Hechos del ${d} de ${nombreMes.format(f)}`,
          oninput: (e) => {
            const r = registro(k); r.d[d] = e.target.value; if (!e.target.value.trim()) delete r.d[d];
            li.classList.toggle("con-texto", !!e.target.value.trim()); guardarPronto(); contar(); autoAltura(e.target);
          } });
        t.value = (reg.d && reg.d[d]) || "";
        const li = h("li", { class: t.value.trim() ? "con-texto" : "" },
          h("span", { class: "dnum" }, String(d).padStart(2, "0")), h("span", { class: "dsem" }, nombreSem.format(f).replace(".", "")), t);
        lista.append(li);
      }
      aplicarEdicion();
      lista.querySelectorAll("textarea").forEach(autoAltura);
    }
    const det = h("details", { class: "hechos" }, h("summary", {}, "Hechos relevantes", cuenta), lista);
    det.addEventListener("toggle", () => { if (det.open) { armar(); requestAnimationFrame(() => lista.querySelectorAll("textarea").forEach(autoAltura)); } });
    contar();

    const art = h("article", { class: "mes vidrio", id: `mes-${k}` },
      h("div", { class: "mes-cab" },
        h("div", { class: "mes-nombre" }, h("h2", {}, mayus(nombreMes.format(new Date(Date.UTC(a, m, 1))))), h("span", {}, String(a))),
        h("div", { class: "reflexion" }, h("label", { class: "etiqueta", for: `r-${k}` }, "Reflexión del mes"), (refl.id = `r-${k}`, refl))),
      det);
    requestAnimationFrame(() => autoAltura(refl));
    return art;
  }

  const cont = $("#meses");
  let pintados = 0;
  function totalMeses() {
    const conDatos = Object.keys(datos).map(indiceDe).filter((i) => i >= 0);
    return Math.max(12 + extra * 12, conDatos.length ? Math.max(...conDatos) + 1 : 0);
  }
  function pintarHasta(n) { for (; pintados < n; pintados++) cont.append(crearMes(pintados)); aplicarEdicion(); }

  $("#mas-meses").addEventListener("click", () => { extra += 1; store.set("sc_dia_extra", extra); pintarHasta(totalMeses()); });
  document.addEventListener("sc:edicion", aplicarEdicion);
  window.addEventListener("beforeunload", () => store.set(CLAVE, datos));
  pintarHasta(totalMeses());
})();
