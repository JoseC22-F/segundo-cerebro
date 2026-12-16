/* ============ Segundo cerebro · núcleo compartido ============
   - Menú de secciones (abre en pestaña nueva)
   - Modo edición protegido con código (solo en este navegador)
   - Panel flotante "Tareas diarias"
   Los datos se guardan en localStorage de quien edita; quien abre el
   enlace compartido ve la página en modo lectura y nunca puede editar
   los datos de otra persona.
================================================================= */
(function () {
  "use strict";

  const TZ = "America/Bogota";
  const ROOT = document.body.dataset.root || "";

  const SECCIONES = [
    { id: "al-terminar-el-dia", nombre: "Al terminar el día", color: "#a78bfa" },
    { id: "economia",           nombre: "Economía",           color: "#34d399" },
    { id: "ocio",               nombre: "Ocio",               color: "#f472b6" },
    { id: "idiomas",            nombre: "Idiomas",            color: "#38bdf8" },
    { id: "medicina",           nombre: "Medicina",           color: "#fb7185" },
    { id: "filosofia",          nombre: "Filosofía",          color: "#94a3b8" },
    { id: "deporte",            nombre: "Deporte",            color: "#fb923c" },
    { id: "literatura",         nombre: "Literatura",         color: "#fbbf24" },
    { id: "cine",               nombre: "Cine",               color: "#818cf8" },
    { id: "repaso-diario",      nombre: "Repaso diario",      color: "#22d3ee" },
  ];
  const seccionPorId = (id) => SECCIONES.find((s) => s.id === id);
  const urlSeccion = (id) => `${ROOT}secciones/${id}.html`;

  /* ---------- utilidades ---------- */
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
  };
  function h(tag, attrs, ...hijos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const c of hijos.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  }
  function claveHoy(fecha = new Date()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  /* ---------- código de edición ---------- */
  const bytesAHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  async function derivar(pin, saltHex) {
    if (window.crypto && crypto.subtle) {
      const enc = new TextEncoder();
      const clave = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(saltHex), iterations: 150000, hash: "SHA-256" }, clave, 256);
      return bytesAHex(bits);
    }
    let x = 5381; const s = saltHex + pin;               // alternativa sin crypto.subtle
    for (let i = 0; i < 20000; i++) x = ((x << 5) + x + s.charCodeAt(i % s.length)) >>> 0;
    return x.toString(16);
  }
  const tienePin = () => !!store.get("sc_pin", null);
  async function crearPin(pin) {
    const salt = bytesAHex(crypto.getRandomValues(new Uint8Array(16)));
    store.set("sc_pin", { salt, hash: await derivar(pin, salt) });
  }
  let fallos = 0, bloqueadoHasta = 0;
  async function verificarPin(pin) {
    if (Date.now() < bloqueadoHasta) return "bloqueado";
    const reg = store.get("sc_pin", null);
    if (reg && (await derivar(pin, reg.salt)) === reg.hash) { fallos = 0; return "ok"; }
    if (++fallos >= 5) { bloqueadoHasta = Date.now() + 30000; fallos = 0; return "bloqueado"; }
    return "mal";
  }

  /* ---------- estado de edición ---------- */
  // El desbloqueo dura 8 h en este navegador (así también vale en las pestañas de cada sección)
  const editando = () => (store.get("sc_edit_hasta", 0) || 0) > Date.now();
  function aplicarEdicion() {
    document.body.classList.toggle("editando", editando());
    const b = document.getElementById("btn-edicion");
    if (b) {
      b.querySelector("span").textContent = editando() ? "Salir de edición" : "Modo edición";
      b.classList.toggle("suave", !editando());
      b.classList.toggle("peligro", editando());
    }
    document.dispatchEvent(new CustomEvent("sc:edicion"));
  }

  /* ---------- tareas ---------- */
  const leerTareas = () => store.get("sc_tareas", []);
  function guardarTareas(t) { store.set("sc_tareas", t); document.dispatchEvent(new CustomEvent("sc:tareas")); }
  function estadoReal(t, hoy) {
    if (t.estado === "hecha") return "hecha";
    if (t.estado === "olvidada") return "olvidada";
    return t.fecha < hoy ? "olvidada" : "pendiente";   // lo pendiente de días anteriores pasa a rojo solo
  }
  function tareasVisibles() {
    const hoy = claveHoy();
    return leerTareas()
      .map((t) => ({ ...t, real: estadoReal(t, hoy) }))
      // hoy, y lo de días anteriores que sigue sin resolverse; lo completado o marcado "no completada" pasa al historial
      .filter((t) => t.fecha === hoy || (t.fecha < hoy && t.estado === "pendiente"));
  }

  /* Cambios sobre tareas: piden el mismo código del modo edición (salvo que ya esté activo).
     Tras un código correcto se recuerda 15 min solo en esta pestaña, para no pedirlo en cada toque. */
  let autorizadoHasta = 0, pidiendoCodigo = false;
  async function autorizar() {
    if (editando() || Date.now() < autorizadoHasta) return true;
    if (pidiendoCodigo) return false;
    pidiendoCodigo = true; const ok = await pedirCodigo(); pidiendoCodigo = false;
    if (ok) autorizadoHasta = Date.now() + 15 * 60 * 1000;
    return ok;
  }
  async function cambiarEstado(id, estado) {
    if (!(await autorizar())) return false;
    const hoy = claveHoy();
    guardarTareas(leerTareas().map((x) => {
      if (x.id !== id) return x;
      // "dejar pendiente" una tarea de un día anterior la pasa a hoy (se conserva la fecha original)
      if (estado === "pendiente" && x.fecha < hoy) return { ...x, estado, fechaOriginal: x.fechaOriginal || x.fecha, fecha: hoy };
      return { ...x, estado, resuelta: estado === "pendiente" ? null : Date.now() };
    }));
    return true;
  }
  function eliminarTarea(id) { if (editando()) guardarTareas(leerTareas().filter((x) => x.id !== id)); }

  function tareasProximas() {
    const hoy = claveHoy();
    return leerTareas()
      .filter((t) => t.fecha > hoy)
      .map((t) => ({ ...t, real: estadoReal(t, hoy) }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creada || 0) - (b.creada || 0));
  }
  function etiquetaFecha(clave) {
    const man = new Date(claveHoy() + "T12:00:00Z"); man.setUTCDate(man.getUTCDate() + 1);
    if (clave === man.toISOString().slice(0, 10)) return "Mañana";
    return new Intl.DateTimeFormat("es", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(clave + "T12:00:00Z")).replace(".", "");
  }

  /* ---------- cabecera ---------- */
  const SVG_CEREBRO = `<svg viewBox="0 0 64 50" aria-hidden="true"><defs><linearGradient id="gm" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#86ccff"/><stop offset=".55" stop-color="#3b9dff"/><stop offset="1" stop-color="#1b4fd6"/></linearGradient></defs><path d="M8 28C2 20 8 8 19 6c5-4 15-4 21 0 9-2 18 4 17 14 4 5 2 12-4 14-3 4-9 4-13 2-4 3-10 3-14 0-5 1-10-1-13-6-2-1-4-2-5-2z" fill="url(#gm)"/><path d="M30 8c-2 8 3 12 0 20M18 16c6 2 8 8 4 12M42 14c-5 3-5 9 0 12M12 26c4 0 7 2 9 5M48 28c-4 0-6 2-8 5" fill="none" stroke="#06143a" stroke-width="2" stroke-linecap="round" opacity=".6"/></svg>`;
  const ICONO_CANDADO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
  const ICONO_FLECHA = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;

  function construirCabecera() {
    const lista = h("ul", { class: "menu-lista", id: "menu-lista", role: "menu" });
    SECCIONES.forEach((s) => {
      lista.append(h("li", { role: "none" },
        h("a", { href: urlSeccion(s.id), target: "_blank", rel: "noopener", role: "menuitem" },
          h("i", { class: "punto", style: `background:${s.color};color:${s.color}` }), s.nombre, h("span", { class: "ext" }, "↗"))));
    });
    lista.append(h("li", { class: "sep", role: "separator" }), h("li", { role: "none" },
      h("a", { href: `${ROOT}secciones/historial.html`, target: "_blank", rel: "noopener", role: "menuitem" },
        h("i", { class: "punto", style: "background:#e5e7eb;color:#e5e7eb" }), "Historial de tareas", h("span", { class: "ext" }, "↗"))));
    const menu = h("div", { class: "menu" },
      h("button", { class: "btn suave", type: "button", "aria-haspopup": "true", "aria-expanded": "false", id: "btn-menu" },
        "Secciones", h("span", { html: "" })),
      lista);
    menu.querySelector("#btn-menu span").innerHTML = ICONO_FLECHA;
    const cerrar = () => { menu.classList.remove("abierto"); menu.querySelector("#btn-menu").setAttribute("aria-expanded", "false"); };
    menu.querySelector("#btn-menu").addEventListener("click", (e) => {
      e.stopPropagation();
      const ab = menu.classList.toggle("abierto");
      e.currentTarget.setAttribute("aria-expanded", String(ab));
    });
    document.addEventListener("click", (e) => { if (!menu.contains(e.target)) cerrar(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });

    const btnEd = h("button", { class: "btn suave", type: "button", id: "btn-edicion", onclick: alternarEdicion });
    btnEd.innerHTML = `${ICONO_CANDADO}<span>Modo edición</span>`;

    const marca = h("a", { class: "marca", href: `${ROOT}index.html`, "aria-label": "Segundo cerebro, inicio" });
    marca.innerHTML = `${SVG_CEREBRO}<span>Segundo cerebro</span>`;

    const header = h("header", { class: "topbar" }, marca, h("div", { class: "acciones" }, menu, btnEd));
    const banda = h("div", { class: "banda-edicion" }, "Modo edición activo · los cambios se guardan en este dispositivo");
    document.body.prepend(banda);
    banda.after(header);
  }

  /* ---------- modal de código ---------- */
  function pedirCodigo() {
    return new Promise((resolve) => {
      const crear = !tienePin();
      const inpPin = h("input", { type: "password", inputmode: "numeric", autocomplete: crear ? "new-password" : "current-password", placeholder: "••••", "aria-label": "Código", maxlength: "24" });
      const inpConf = crear ? h("input", { type: "password", inputmode: "numeric", autocomplete: "new-password", placeholder: "Repite el código", "aria-label": "Repetir código", maxlength: "24" }) : null;
      const error = h("p", { class: "error", role: "alert" });
      const cerrar = (v) => { fondo.remove(); resolve(v); };
      const enviar = async () => {
        const pin = inpPin.value.trim();
        if (crear) {
          if (pin.length < 4) { error.textContent = "Usa al menos 4 caracteres."; return; }
          if (pin !== inpConf.value.trim()) { error.textContent = "Los códigos no coinciden."; return; }
          await crearPin(pin); cerrar(true); return;
        }
        const r = await verificarPin(pin);
        if (r === "ok") cerrar(true);
        else { error.textContent = r === "bloqueado" ? "Demasiados intentos. Espera 30 segundos." : "Código incorrecto."; inpPin.select(); }
      };
      const fondo = h("div", { class: "fondo-modal abierto", onclick: (e) => { if (e.target === fondo) cerrar(false); } },
        h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "t-modal", onsubmit: (e) => { e.preventDefault(); enviar(); } },
          h("h3", { id: "t-modal" }, crear ? "Crea tu código" : "Modo edición"),
          h("p", {}, crear
            ? "Será tu llave para editar. Se guarda cifrado solo en este navegador; quien abra tu enlace solo podrá mirar."
            : "Escribe tu código para desbloquear la edición."),
          inpPin, inpConf, error,
          h("div", { class: "fila" },
            h("button", { class: "btn suave", type: "button", onclick: () => cerrar(false) }, "Cancelar"),
            h("button", { class: "btn", type: "submit" }, crear ? "Guardar y entrar" : "Desbloquear"))));
      fondo.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(false); });
      document.body.append(fondo);
      inpPin.focus();
    });
  }
  async function alternarEdicion() {
    if (editando()) { store.set("sc_edit_hasta", 0); aplicarEdicion(); return; }
    if (await pedirCodigo()) { store.set("sc_edit_hasta", Date.now() + 8 * 3600 * 1000); aplicarEdicion(); }
  }

  /* ---------- panel Tareas diarias ---------- */
  function construirPanel() {
    const sel = h("select", { "aria-label": "Sección de la tarea", id: "tarea-seccion" },
      SECCIONES.map((s) => h("option", { value: s.id }, s.nombre)));
    const inp = h("input", { type: "text", id: "tarea-titulo", placeholder: "Nueva tarea…", maxlength: "90", autocomplete: "off", "aria-label": "Título de la tarea" });
    const fechaInp = h("input", { type: "date", id: "tarea-fecha", "aria-label": "Fecha de realización", required: "", value: claveHoy() });
    let estadoNuevo = "pendiente";
    const botonesEstado = [["hecha", "Completada"], ["pendiente", "Pendiente"], ["olvidada", "No completada"]].map(([e, txt]) =>
      h("button", { type: "button", class: "opt-estado", "data-e": e, "aria-pressed": String(e === estadoNuevo),
        onclick: () => { estadoNuevo = e; botonesEstado.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.e === e))); } }, txt));
    let pidiendo = false;
    const form = h("form", { class: "nueva-tarea", onsubmit: async (e) => {
      e.preventDefault();
      const titulo = inp.value.trim(); if (!titulo || pidiendo) return;
      pidiendo = true; const ok = await autorizar(); pidiendo = false;
      if (!ok) return;
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaInp.value) ? fechaInp.value : claveHoy();
      guardarTareas([...leerTareas(), { id: uid(), titulo, seccion: sel.value, fecha, estado: estadoNuevo, creada: Date.now() }]);
      inp.value = ""; inp.focus();
    } },
      inp,
      h("label", { class: "campo-form" }, h("span", {}, "Sección"), sel),
      h("label", { class: "campo-form" }, h("span", {}, "Fecha"), fechaInp),
      h("div", { class: "estado-form", role: "group", "aria-label": "Estado de la tarea" }, ...botonesEstado),
      h("button", { class: "btn pequeno", type: "submit" }, "Añadir tarea"));

    const lista = h("ul", { class: "lista-tareas", id: "lista-tareas" });
    const progreso = h("span", { class: "progreso", id: "progreso-tareas" });
    const barra = h("div", { class: "barra", "aria-hidden": "true" }, h("i"));
    const btnMin = h("button", { class: "minimizar", type: "button", "aria-label": "Minimizar o expandir tareas", title: "Minimizar / expandir" }, "–");
    const panel = h("aside", { class: "panel-tareas", id: "panel-tareas", "aria-label": "Tareas diarias" },
      h("div", { class: "cab" }, h("h3", {}, "Tareas diarias"), progreso, btnMin),
      barra, lista, form,
      h("div", { class: "leyenda" },
        h("span", {}, h("i", { style: "background:var(--verde)" }), "Completada"),
        h("span", {}, h("i", { style: "background:var(--naranja)" }), "Pendiente"),
        h("span", {}, h("i", { style: "background:var(--rojo)" }), "No completada")),
      h("a", { class: "enlace-historial", href: `${ROOT}secciones/historial.html`, target: "_blank", rel: "noopener" }, "Historial de tareas ↗"));
    document.body.append(panel);
    document.body.classList.add("con-tareas");

    const minimizadaPorDefecto = window.matchMedia("(max-width: 1099px)").matches;
    const min = store.get("sc_panel_min", null);
    panel.classList.toggle("min", min === null ? minimizadaPorDefecto : min);
    btnMin.textContent = panel.classList.contains("min") ? "+" : "–";
    btnMin.addEventListener("click", () => {
      const m = panel.classList.toggle("min");
      btnMin.textContent = m ? "+" : "–"; store.set("sc_panel_min", m);
    });

    function pintar() {
      const ts = tareasVisibles(), prox = tareasProximas();
      lista.replaceChildren();
      if (!ts.length) lista.append(h("li", { class: "vacio" }, "Sin tareas por hoy. Añade la primera abajo."));
      const item = (t) => {
        const sec = seccionPorId(t.seccion), hoy = claveHoy();
        const mk = (e, txt, tit) => h("button", {
          class: "btn-estado" + (t.real === e ? " activo" : ""), "data-e": e, type: "button", title: tit, "aria-label": tit, "aria-pressed": String(t.real === e),
          onclick: () => cambiarEstado(t.id, e),
        }, txt);
        return h("li", { class: `tarea ${t.real}` },
          h("div", { class: "fila-tarea" },
            h("i", { class: "estado", title: { hecha: "Completada", pendiente: "Pendiente", olvidada: "No completada" }[t.real] }),
            h("div", {}, h("span", { class: "titulo" }, t.titulo),
              sec ? h("a", { class: "seccion", href: urlSeccion(sec.id), target: "_blank", rel: "noopener" }, `${sec.nombre} ↗`) : null,
              t.fecha < hoy ? h("span", { class: "seccion" }, "De un día anterior") : null,
              t.fecha > hoy ? h("span", { class: "seccion" }, etiquetaFecha(t.fecha)) : null),
            h("button", { class: "borrar", type: "button", title: "Eliminar tarea", "aria-label": "Eliminar tarea", onclick: () => eliminarTarea(t.id) }, "×")),
          h("div", { class: "botones-estado", role: "group", "aria-label": "Estado de la tarea" },
            mk("hecha", "Completa", "Marcar como completada"),
            mk("pendiente", "Pendiente", t.fecha < hoy ? "Dejar pendiente (pasa a hoy)" : "Dejar pendiente"),
            mk("olvidada", "No completa", "Marcar como no completada")));
      };
      ts.forEach((t) => lista.append(item(t)));
      if (prox.length) {
        lista.append(h("li", { class: "subtitulo-lista" }, `Próximas · ${prox.length}`));
        prox.forEach((t) => lista.append(item(t)));
      }
      const hechas = ts.filter((t) => t.real === "hecha").length;
      progreso.textContent = ts.length ? `${hechas}/${ts.length}` : "";
      barra.firstChild.style.width = ts.length ? `${(hechas / ts.length) * 100}%` : "0";
    }
    document.addEventListener("sc:tareas", pintar);
    document.addEventListener("sc:edicion", pintar);
    window.addEventListener("storage", (e) => { if (e.key === "sc_tareas") pintar(); if (e.key === "sc_edit_hasta") aplicarEdicion(); });
    // al cambiar el día, repinta (lo pendiente de ayer pasa a rojo)
    let dia = claveHoy();
    setInterval(() => { if (claveHoy() !== dia) { dia = claveHoy(); pintar(); } }, 30000);
    pintar();

    // pequeño movimiento elástico al deslizar la página
    let off = 0, vel = 0, ultimo = window.scrollY;
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducir) {
      window.addEventListener("scroll", () => {
        const d = window.scrollY - ultimo; ultimo = window.scrollY;
        vel += Math.max(-40, Math.min(40, -d * 0.35));
      }, { passive: true });
      (function paso() {
        vel += -off * 0.07; vel *= 0.84; off += vel;
        if (Math.abs(off) < 0.05 && Math.abs(vel) < 0.05) { off = 0; vel = 0; }
        panel.style.transform = off ? `translateY(${off.toFixed(2)}px)` : "";
        requestAnimationFrame(paso);
      })();
    }
  }

  /* ---------- inicio ---------- */
  function iniciar() {
    construirCabecera();
    construirPanel();
    aplicarEdicion();
  }
  window.SC = { SECCIONES, seccionPorId, urlSeccion, store, h, claveHoy, tareasVisibles, editando, TZ, ROOT, leerTareas, estadoReal, autorizar, cambiarEstado, eliminarTarea };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
