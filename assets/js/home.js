/* ============ Segundo cerebro · página principal ============ */
(function () {
  "use strict";
  const { h, store, claveHoy, TZ, editando, seccionPorId, urlSeccion, tareasVisibles } = window.SC;
  const $ = (s, r = document) => r.querySelector(s);
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ---------- Saludo ---------- */
  function saludo() {
    const hora = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date());
    $("#saludo").textContent = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  }

  /* ---------- Relojes (digitales, sin animación) ---------- */
  const fmtHora = {};
  function partesHora(tz, fecha) {
    fmtHora[tz] = fmtHora[tz] || new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const p = {}; fmtHora[tz].formatToParts(fecha).forEach((x) => { p[x.type] = x.value; });
    return p.hour.padStart(2, "0") + p.minute.padStart(2, "0") + p.second.padStart(2, "0");
  }
  function crearReloj(cont) {
    const tz = cont.dataset.tz, celdas = [];
    for (let g = 0; g < 3; g++) {
      if (g) cont.append(h("div", { class: "sep", "aria-hidden": "true" }, h("i"), h("i")));
      const grupo = h("div", { class: "grupo" });
      for (let k = 0; k < 2; k++) { const c = h("span", { class: "d" }, "0"); celdas.push(c); grupo.append(c); }
      cont.append(grupo);
    }
    const actualizar = () => { const v = partesHora(tz, new Date()); celdas.forEach((c, i) => { if (c.textContent !== v[i]) c.textContent = v[i]; }); };
    actualizar();
    return actualizar;
  }
  const relojes = [...document.querySelectorAll(".digital")].map(crearReloj);
  (function tic() { relojes.forEach((f) => f()); setTimeout(tic, 1000 - (Date.now() % 1000) + 5); })();

  function diferenciaHoras(tz) {
    const ms = (z) => { const p = {}; new Intl.DateTimeFormat("en-US", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach((x) => { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
    return Math.round((ms(tz) - ms(TZ)) / 3600000);
  }
  function pintarDiferencias() {
    document.querySelectorAll("[data-dif]").forEach((el) => {
      const d = diferenciaHoras(el.dataset.dif);
      el.textContent = `${d >= 0 ? "+" : "−"}${Math.abs(d)} h vs. Bogotá`;
    });
  }

  /* ---------- Fecha de hoy ---------- */
  const fmtDia = (opts) => new Intl.DateTimeFormat("es-CO", { timeZone: TZ, ...opts });
  function pintarHoy() {
    const f = new Date();
    $("#cal-semana").textContent = mayus(fmtDia({ weekday: "long" }).format(f));
    $("#cal-numero").textContent = fmtDia({ day: "numeric" }).format(f);
    $("#cal-mes-anio").textContent = mayus(fmtDia({ month: "long" }).format(f)) + " " + fmtDia({ year: "numeric" }).format(f);
  }
  let diaPintado = claveHoy();
  setInterval(() => {                                    // se renueva solo al cambiar el día en Bogotá
    if (claveHoy() === diaPintado) return;
    diaPintado = claveHoy(); pintarHoy(); saludo(); pintarCerebro();
  }, 15000);

  /* ---------- Frases (varias; se agregan, editan y eliminan en modo edición) ---------- */
  const FRASE_INICIAL = "Quien no está preso de la necesidad, está preso del miedo: unos no duermen por la ansiedad de tener las cosas que no tienen, y otros no duermen por el pánico de perder las cosas que tienen.";
  function leerFrases() {
    const d = store.get("sc_frases", null);
    if (d && Array.isArray(d.lista)) return d;
    const vieja = store.get("sc_frase", null);                // compatibilidad con la versión anterior
    return { lista: [{ id: "inicial", texto: vieja ? vieja.texto : FRASE_INICIAL, autor: vieja ? vieja.autor || "" : "" }], activa: "inicial" };
  }
  const guardarFrases = (d) => { store.set("sc_frases", d); pintarFrase(); };
  let idxVista = null, enEdicionId = null;

  function pintarFrase() {
    const d = leerFrases();
    if (idxVista === null || idxVista >= d.lista.length) idxVista = Math.max(0, d.lista.findIndex((f) => f.id === d.activa));
    const f = d.lista[idxVista];
    $("#frase").hidden = !f;
    $("#frase-texto").textContent = f ? f.texto : "";
    $("#frase-autor").textContent = f && f.autor ? f.autor : "";
    $("#frase-nav").hidden = d.lista.length < 2;
    $("#frase-pos").textContent = `${idxVista + 1} / ${d.lista.length}`;

    const ul = $("#frase-lista"); ul.replaceChildren();
    if (!d.lista.length) ul.append(h("li", { class: "frase-vacia" }, "No hay frases. Agrega la primera abajo."));
    d.lista.forEach((fr) => {
      ul.append(h("li", { class: fr.id === d.activa ? "activa" : "" },
        h("span", { class: "txt" }, fr.texto, fr.autor ? h("small", {}, " — " + fr.autor) : null),
        h("span", { class: "acc" },
          fr.id === d.activa ? h("button", { type: "button", disabled: "", title: "Es la frase que se muestra al abrir" }, "Mostrada") : h("button", { type: "button", onclick: () => { guardarFrases({ ...leerFrases(), activa: fr.id }); idxVista = null; pintarFrase(); } }, "Mostrar"),
          h("button", { type: "button", onclick: () => empezarEdicion(fr.id) }, "Editar"),
          h("button", { type: "button", class: "del", onclick: () => eliminarFrase(fr.id) }, "Eliminar"))));
    });
  }
  function empezarEdicion(id) {
    const fr = leerFrases().lista.find((f) => f.id === id); if (!fr) return;
    enEdicionId = id; $("#frase-input").value = fr.texto; $("#frase-autor-input").value = fr.autor || "";
    $("#frase-form-titulo").textContent = "Editar frase"; $("#frase-guardar").textContent = "Guardar cambios"; $("#frase-cancelar").hidden = false;
    $("#frase-input").focus();
  }
  function terminarEdicion() {
    enEdicionId = null; $("#frase-input").value = ""; $("#frase-autor-input").value = "";
    $("#frase-form-titulo").textContent = "Agregar frase"; $("#frase-guardar").textContent = "Agregar"; $("#frase-cancelar").hidden = true;
  }
  function eliminarFrase(id) {
    if (!editando()) return;
    const d = leerFrases(), fr = d.lista.find((f) => f.id === id);
    if (!window.confirm(`¿Eliminar esta frase?\n\n“${fr.texto.slice(0, 120)}${fr.texto.length > 120 ? "…" : ""}”`)) return;
    const lista = d.lista.filter((f) => f.id !== id);
    guardarFrases({ lista, activa: d.activa === id ? (lista[0] ? lista[0].id : null) : d.activa });
    idxVista = null; if (enEdicionId === id) terminarEdicion(); pintarFrase();
  }
  $("#frase-form").addEventListener("submit", (e) => {
    e.preventDefault(); if (!editando()) return;
    const texto = $("#frase-input").value.trim(); if (!texto) return;
    const autor = $("#frase-autor-input").value.trim(), d = leerFrases();
    if (enEdicionId) guardarFrases({ ...d, lista: d.lista.map((f) => f.id === enEdicionId ? { ...f, texto, autor } : f) });
    else { const nueva = { id: uid(), texto, autor }; guardarFrases({ lista: [...d.lista, nueva], activa: d.activa || nueva.id }); }
    terminarEdicion(); avisoFrase("Guardada ✓");
  });
  $("#frase-cancelar").addEventListener("click", terminarEdicion);
  $("#frase-prev").addEventListener("click", () => { const n = leerFrases().lista.length; idxVista = (idxVista - 1 + n) % n; pintarFrase(); });
  $("#frase-next").addEventListener("click", () => { const n = leerFrases().lista.length; idxVista = (idxVista + 1) % n; pintarFrase(); });
  function avisoFrase(t) { const o = $("#frase-ok"); o.textContent = t; setTimeout(() => { o.textContent = ""; }, 2500); }

  /* ---------- Divisas (USD y EUR en pesos colombianos) ---------- */
  const fmtTasa = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  async function tasaCOP(mon, fecha) {
    const v = fecha || "latest";
    const urls = [`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${v}/v1/currencies/${mon}.json`, `https://${v}.currency-api.pages.dev/v1/currencies/${mon}.json`];
    for (const u of urls) {
      try { const r = await fetch(u); if (!r.ok) continue; const j = await r.json(); if (j[mon] && j[mon].cop) return { v: j[mon].cop, fecha: j.date }; } catch (e) { /* prueba la siguiente fuente */ }
    }
    return null;
  }
  function pintarDivisa(mon, d) {
    const t = document.querySelector(`.divisa[data-moneda="${mon}"]`); if (!t || !d) return;
    $("[data-v]", t).textContent = fmtTasa.format(d.v);
    const el = $("[data-var]", t);
    if (d.ayer) {
      const pct = ((d.v - d.ayer) / d.ayer) * 100;
      el.textContent = `${pct > 0 ? "▲" : pct < 0 ? "▼" : "•"} ${fmtPct.format(pct)} % vs. día anterior`;
      el.className = "var " + (pct > 0 ? "sube" : pct < 0 ? "baja" : "");
    } else { el.textContent = "Sin dato del día anterior"; el.className = "var"; }
    const f = new Date(d.fecha + "T12:00:00");
    $("[data-act]", t).textContent = "al " + new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" }).format(f);
  }
  async function cargarDivisas() {
    const cache = store.get("sc_divisas", {});
    ["usd", "eur"].forEach((m) => pintarDivisa(m, cache[m]));
    for (const mon of ["usd", "eur"]) {
      const hoy = await tasaCOP(mon); if (!hoy) continue;
      const ayerD = new Date(hoy.fecha + "T12:00:00Z"); ayerD.setUTCDate(ayerD.getUTCDate() - 1);
      const ayer = await tasaCOP(mon, ayerD.toISOString().slice(0, 10));
      const dato = { v: hoy.v, fecha: hoy.fecha, ayer: ayer ? ayer.v : null };
      cache[mon] = dato; pintarDivisa(mon, dato);
    }
    store.set("sc_divisas", cache);
  }

  /* ---------- Clima ---------- */
  const BOGOTA = { lat: 4.711, lon: -74.0721, nombre: "Bogotá, Colombia" };
  const CODIGOS = {
    0: "Despejado", 1: "Mayormente despejado", 2: "Parcialmente nublado", 3: "Nublado", 45: "Niebla", 48: "Niebla con escarcha",
    51: "Llovizna ligera", 53: "Llovizna", 55: "Llovizna intensa", 56: "Llovizna helada", 57: "Llovizna helada intensa",
    61: "Lluvia ligera", 63: "Lluvia", 65: "Lluvia fuerte", 66: "Lluvia helada", 67: "Lluvia helada fuerte",
    71: "Nevada ligera", 73: "Nevada", 75: "Nevada fuerte", 77: "Granizo fino", 80: "Chubascos ligeros", 81: "Chubascos", 82: "Chubascos fuertes",
    85: "Chubascos de nieve", 86: "Chubascos de nieve fuertes", 95: "Tormenta eléctrica", 96: "Tormenta con granizo", 99: "Tormenta fuerte con granizo",
  };
  const NUBE = (fill, tr = "") => `<path transform="${tr}" fill="${fill}" d="M20 48h27a11 11 0 0 0 1-22 15 15 0 0 0-28-4 12 12 0 0 0 0 26z"/>`;
  const SOL = (cx = 32, cy = 32, r = 11) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffc94d"/><g stroke="#ffb340" stroke-width="3" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180; return `<line x1="${(cx + Math.cos(t) * (r + 5)).toFixed(1)}" y1="${(cy + Math.sin(t) * (r + 5)).toFixed(1)}" x2="${(cx + Math.cos(t) * (r + 10)).toFixed(1)}" y2="${(cy + Math.sin(t) * (r + 10)).toFixed(1)}"/>`; }).join("")}</g>`;
  function iconoClima(c, dia) {
    const luna = `<path d="M38 12a19 19 0 1 0 14 32A16 16 0 0 1 38 12z" fill="#cfe3ff"/>`;
    let s;
    if (c === 0 || c === 1) s = dia ? SOL() : luna;
    else if (c === 2) s = (dia ? SOL(24, 22, 9) : `<g transform="translate(-10 -12) scale(.8)">${luna}</g>`) + NUBE("#e2e8f0", "translate(4 4)");
    else if (c === 3) s = NUBE("#94a3b8", "translate(-4 -4) scale(.9)") + NUBE("#e2e8f0", "translate(4 6)");
    else if (c === 45 || c === 48) s = NUBE("#e2e8f0", "translate(0 -4)") + `<g stroke="#94a3b8" stroke-width="3.5" stroke-linecap="round"><path d="M12 50h40M18 58h30"/></g>`;
    else if ((c >= 71 && c <= 77) || c === 85 || c === 86) s = NUBE("#e2e8f0", "translate(0 -6)") + `<g fill="#fff" stroke="#94a3b8" stroke-width="1.5"><circle cx="22" cy="54" r="3"/><circle cx="34" cy="58" r="3"/><circle cx="46" cy="54" r="3"/></g>`;
    else if (c >= 95) s = NUBE("#64748b", "translate(0 -6)") + `<path d="M34 42l-8 12h8l-4 10 14-16h-9l5-6z" fill="#ffc94d" stroke="#ffb340" stroke-width="1.5" stroke-linejoin="round"/>`;
    else s = NUBE(c >= 61 ? "#cbd5e1" : "#e2e8f0", "translate(0 -6)") + `<g stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"><path d="M22 52l-3 8M34 52l-3 8M46 52l-3 8"/></g>`;
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${s}</svg>`;
  }
  const r0 = (n) => Math.round(n);
  const hhmm = (iso) => iso.slice(11, 13) + ":00";

  async function cargarClima(ubic) {
    $("#clima-lugar").textContent = ubic.nombre || "Tu ubicación";
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${ubic.lat.toFixed(3)}&longitude=${ubic.lon.toFixed(3)}`
      + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day"
      + "&hourly=temperature_2m,precipitation_probability"
      + "&daily=temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max"
      + "&timezone=auto&forecast_days=2&wind_speed_unit=kmh";
    try {
      const r = await fetch(url); if (!r.ok) throw new Error("clima");
      pintarClima(await r.json());
    } catch (e) {
      $("#clima-desc").textContent = "No se pudo cargar el clima";
      $("#clima-avisos").replaceChildren(h("li", { class: "aviso atencion" }, "Sin conexión con el servicio del clima. Reintentaré en unos minutos."));
    }
  }
  function pintarClima(d) {
    const c = d.current, hor = d.hourly, dia = d.daily;
    $("#clima-temp").textContent = r0(c.temperature_2m);
    $("#clima-desc").textContent = CODIGOS[c.weather_code] || "—";
    $("#clima-icono").innerHTML = iconoClima(c.weather_code, c.is_day === 1);
    $("#clima-sens").textContent = `${r0(c.apparent_temperature)}°`;
    $("#clima-rango").textContent = `${r0(dia.temperature_2m_min[0])}° / ${r0(dia.temperature_2m_max[0])}°`;
    $("#clima-hum").textContent = `${r0(c.relative_humidity_2m)} %`;
    $("#clima-viento").textContent = `${r0(c.wind_speed_10m)} km/h`;
    let i0 = hor.time.findIndex((t) => t >= c.time.slice(0, 13) + ":00"); if (i0 < 0) i0 = 0;
    const fin = Math.min(i0 + 24, hor.time.length);
    const temps = hor.temperature_2m.slice(i0, fin), horas = hor.time.slice(i0, fin), lluvia = hor.precipitation_probability.slice(i0, fin);
    pintarGrafica(temps, horas);
    pintarAvisos({ c, dia, temps, horas, lluvia });
  }
  function pintarGrafica(t, horas) {
    const svg = $("#clima-svg"), W = 340, H = 84, pad = 16;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.removeAttribute("preserveAspectRatio");
    const mn = Math.min(...t) - 1, mx = Math.max(...t) + 1;
    const X = (i) => (i / (t.length - 1)) * W, Y = (v) => pad + (1 - (v - mn) / (mx - mn || 1)) * (H - pad * 2 - 6);
    let ruta = `M${X(0)} ${Y(t[0])}`;
    for (let i = 1; i < t.length; i++) { const m = (X(i - 1) + X(i)) / 2; ruta += ` C${m} ${Y(t[i - 1])} ${m} ${Y(t[i])} ${X(i)} ${Y(t[i])}`; }
    const iMax = t.indexOf(Math.max(...t)), iMin = t.indexOf(Math.min(...t));
    const etiq = (i, txt, dy) => `<text x="${Math.min(Math.max(X(i), 12), W - 12)}" y="${Y(t[i]) + dy}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#e8eaee">${txt}</text><circle cx="${X(i)}" cy="${Y(t[i])}" r="3.5" fill="#07080a" stroke="#86ccff" stroke-width="2"/>`;
    let ticks = "";
    for (let i = 0; i < t.length; i += 6) ticks += `<text x="${Math.min(Math.max(X(i), 14), W - 14)}" y="${H - 1}" text-anchor="middle" font-size="9" font-weight="600" fill="#626a77">${i === 0 ? "ahora" : horas[i].slice(11, 13) + "h"}</text>`;
    svg.innerHTML = `<defs><linearGradient id="g-t" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3b9dff" stop-opacity=".35"/><stop offset="1" stop-color="#3b9dff" stop-opacity="0"/></linearGradient>
      <linearGradient id="g-l" x1="0" x2="1"><stop offset="0" stop-color="#38d9ff"/><stop offset="1" stop-color="#3b9dff"/></linearGradient></defs>
      <path d="${ruta} L${W} ${H - 14} L0 ${H - 14}Z" fill="url(#g-t)"/><path d="${ruta}" fill="none" stroke="url(#g-l)" stroke-width="2.4" stroke-linecap="round"/>
      ${etiq(iMax, `${r0(t[iMax])}°`, -8)}${iMin !== iMax ? etiq(iMin, `${r0(t[iMin])}°`, 17) : ""}${ticks}`;
  }
  function pintarAvisos({ c, dia, temps, horas, lluvia }) {
    const av = [];
    const hasta6 = temps.slice(0, 7), ahora = temps[0];
    const bajada = Math.min(...hasta6) - ahora, subida = Math.max(...hasta6) - ahora;
    if (bajada <= -4) av.push(["atencion", `Bajará unos ${Math.abs(r0(bajada))}° en las próximas horas (${hhmm(horas[hasta6.indexOf(Math.min(...hasta6))])}): lleva una capa extra.`]);
    else if (subida >= 4) av.push(["atencion", `Subirá unos ${r0(subida)}° en las próximas horas (${hhmm(horas[hasta6.indexOf(Math.max(...hasta6))])}): ropa ligera y agua.`]);
    const amp = Math.max(...temps) - Math.min(...temps);
    if (amp >= 8) av.push(["atencion", `Amplitud térmica de ${r0(amp)}° en 24 h (${r0(Math.min(...temps))}° a ${r0(Math.max(...temps))}°): mejor vestirse por capas.`]);
    const pl = Math.max(...lluvia.slice(0, 13));
    if (pl >= 40) av.push(["alerta", `Probabilidad de lluvia de ${pl} % hacia las ${hhmm(horas[lluvia.indexOf(pl)])}: lleva paraguas.`]);
    if (dia.uv_index_max[0] >= 8) av.push(["alerta", `Índice UV muy alto hoy (${r0(dia.uv_index_max[0])}): protector solar y evita el sol del mediodía.`]);
    else if (dia.uv_index_max[0] >= 6) av.push(["atencion", `Índice UV alto hoy (${r0(dia.uv_index_max[0])}): protección solar recomendada.`]);
    const sens = c.apparent_temperature - c.temperature_2m;
    if (Math.abs(sens) >= 3) av.push(["atencion", `La sensación térmica es de ${r0(c.apparent_temperature)}°, ${sens > 0 ? "más cálida" : "más fría"} que el termómetro.`]);
    const dm = dia.temperature_2m_max[1] - dia.temperature_2m_max[0];
    if (Math.abs(dm) >= 3) av.push(["neutro", `Mañana la máxima será ${r0(Math.abs(dm))}° ${dm > 0 ? "mayor" : "menor"} que hoy (${r0(dia.temperature_2m_max[1])}°).`]);
    if (c.wind_speed_10m >= 35) av.push(["atencion", `Viento fuerte (${r0(c.wind_speed_10m)} km/h).`]);
    if (!av.length) av.push(["neutro", "Sin cambios bruscos previstos: temperatura estable en las próximas horas."]);
    $("#clima-avisos").replaceChildren(...av.slice(0, 4).map(([k, t]) => h("li", { class: `aviso ${k}` }, t)));
  }
  async function nombreLugar(lat, lon) {
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=es`);
      const j = await r.json();
      return [j.city || j.locality, j.principalSubdivision, j.countryName].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 2).join(", ");
    } catch (e) { return ""; }
  }
  let ubicActual = null;
  function geolocalizar(forzar) {
    if (!navigator.geolocation) return Promise.resolve(null);
    return new Promise((res) => navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { timeout: 10000, maximumAge: forzar ? 0 : 3600000 }));
  }
  async function iniciarClima(forzar) {
    let u = forzar ? null : store.get("sc_ubicacion", null);
    if (u) { ubicActual = u; cargarClima(u); return; }
    if (!forzar) { ubicActual = BOGOTA; cargarClima(BOGOTA); }     // muestra Bogotá al instante mientras llega el permiso
    else $("#clima-lugar").textContent = "Buscando tu ubicación…";
    const g = await geolocalizar(forzar);
    if (g) {
      u = { ...g, nombre: (await nombreLugar(g.lat, g.lon)) || "Tu ubicación" };
      store.set("sc_ubicacion", u); ubicActual = u; cargarClima(u);
    } else if (forzar) {
      ubicActual = store.get("sc_ubicacion", null) || BOGOTA; cargarClima(ubicActual);
    }
  }
  $("#clima-ubicar").addEventListener("click", () => iniciarClima(true));
  setInterval(() => { if (ubicActual) cargarClima(ubicActual); }, 15 * 60 * 1000);
  setInterval(cargarDivisas, 30 * 60 * 1000);

  /* ---------- Cerebro con puntos ---------- */
  const forma = $("#cb-forma"), puntosG = $("#puntos"), fantasmaG = $("#puntos-fantasma"), tip = $("#cerebro-tip"), svg = $("#cerebro-svg");
  const NS = "http://www.w3.org/2000/svg";
  let slots = [];
  function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
  function generarSlots() {
    const bb = forma.getBBox(); if (!bb.width) return [];
    const sep = 36, out = [];
    const dentro = (x, y) => { const m = 13; return [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => forma.isPointInFill(new DOMPoint(x + dx, y + dy))); };
    for (let i = 1; i < 4000 && out.length < 90; i++) {
      const x = bb.x + halton(i, 2) * bb.width, y = bb.y + halton(i, 3) * bb.height;
      if (!dentro(x, y)) continue;
      if (out.every((p) => Math.hypot(p.x - x, p.y - y) >= sep)) out.push({ x, y });
    }
    return out;
  }
  function pintarCerebro() {
    if (!slots.length) slots = generarSlots();
    const ts = tareasVisibles();
    puntosG.replaceChildren(); fantasmaG.replaceChildren();
    $("#cerebro-vacio").hidden = ts.length > 0;
    if (!ts.length) slots.slice(0, 7).forEach((p) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", 8); c.setAttribute("class", "punto-fantasma"); fantasmaG.append(c); });
    ts.forEach((t, i) => {
      const base = slots[i % slots.length] || { x: 300, y: 180 };
      const p = i < slots.length ? base : { x: base.x + 14, y: base.y + 14 };
      const sec = seccionPorId(t.seccion);
      const a = document.createElementNS(NS, "a");
      a.setAttribute("href", urlSeccion(t.seccion)); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener");
      a.setAttribute("class", `punto-tarea ${t.real}`); a.setAttribute("tabindex", "0");
      const est = { hecha: "completada", pendiente: "pendiente", olvidada: "no completada" }[t.real];
      a.setAttribute("aria-label", `${t.titulo}, ${est}. Ir a ${sec ? sec.nombre : "sección"}`);
      a.innerHTML = `<circle class="halo" cx="${p.x}" cy="${p.y}" r="15"/><circle class="nucleo" cx="${p.x}" cy="${p.y}" r="9"/>`;
      const mostrar = () => {
        const r = svg.getBoundingClientRect(), k = r.width / 600;
        tip.replaceChildren(t.titulo, h("small", {}, `${sec ? sec.nombre : ""} · ${est}`));
        tip.style.left = `${p.x * k}px`; tip.style.top = `${p.y * k}px`; tip.hidden = false;
      };
      a.addEventListener("mouseenter", mostrar); a.addEventListener("focus", mostrar);
      a.addEventListener("mouseleave", () => { tip.hidden = true; }); a.addEventListener("blur", () => { tip.hidden = true; });
      puntosG.append(a);
    });
    const n = (e) => ts.filter((t) => t.real === e).length;
    $("#cerebro-resumen").replaceChildren(...[["hecha", "var(--verde)", "completadas"], ["pendiente", "var(--naranja)", "pendientes"], ["olvidada", "var(--rojo)", "sin completar"]]
      .filter(([e]) => n(e)).map(([e, col, txt]) => h("li", {}, h("i", { style: `background:${col}` }), `${n(e)} ${txt}`)));
  }
  document.addEventListener("sc:tareas", pintarCerebro);
  window.addEventListener("storage", (e) => { if (e.key === "sc_tareas") pintarCerebro(); });

  /* ---------- Acomodar bloques (modo edición) ---------- */
  function ordenable(cont, clave, { horizontal = false, contOcultos, alCambiar } = {}) {
    const hijos = () => [...cont.children].filter((e) => e.dataset && e.dataset.bloque);
    const leer = () => store.get(clave, { orden: [], ocultos: [] });
    const flechas = horizontal ? ["←", "→"] : ["↑", "↓"];
    const nombres = { "←": "Mover a la izquierda", "→": "Mover a la derecha", "↑": "Mover arriba", "↓": "Mover abajo" };
    hijos().forEach((el) => {
      const mk = (a, txt, tit) => h("button", { type: "button", "data-a": a, title: tit, "aria-label": `${tit}: ${el.dataset.nombre}`, onclick: () => accion(el, a) }, txt);
      el.append(h("div", { class: "herr" }, mk("prev", flechas[0], nombres[flechas[0]]), mk("next", flechas[1], nombres[flechas[1]]), mk("ocultar", "✕", "Ocultar")));
    });
    function accion(el, a) {
      const st = leer();
      if (a === "ocultar") { st.ocultos = [...new Set([...st.ocultos, el.dataset.bloque])]; }
      else {
        const vis = hijos().filter((e) => !e.hidden), i = vis.indexOf(el);
        if (a === "prev" && i > 0) vis[i - 1].before(el);
        if (a === "next" && i < vis.length - 1) vis[i + 1].after(el);
        st.orden = hijos().map((e) => e.dataset.bloque);
      }
      store.set(clave, st); aplicar();
    }
    function aplicar() {
      const st = leer(), ids = hijos().map((e) => e.dataset.bloque);
      const orden = [...st.orden.filter((i) => ids.includes(i)), ...ids.filter((i) => !st.orden.includes(i))];
      orden.forEach((id) => { const el = hijos().find((e) => e.dataset.bloque === id); if (el) cont.append(el); });
      hijos().forEach((el) => { el.hidden = st.ocultos.includes(el.dataset.bloque); });
      const vis = hijos().filter((e) => !e.hidden);
      vis.forEach((el, i) => {
        const t = el.querySelector(":scope > .herr"); if (!t) return;
        t.querySelector('[data-a="prev"]').disabled = i === 0; t.querySelector('[data-a="next"]').disabled = i === vis.length - 1;
      });
      const ocultos = hijos().filter((e) => e.hidden);
      contOcultos.hidden = !ocultos.length; contOcultos.replaceChildren();
      if (ocultos.length) contOcultos.append("Ocultos:", ...ocultos.map((el) => h("button", { type: "button", onclick: () => {
        const s = leer(); s.ocultos = s.ocultos.filter((x) => x !== el.dataset.bloque); store.set(clave, s); aplicar();
      } }, `+ ${el.dataset.nombre}`)));
      if (alCambiar) alCambiar();
    }
    aplicar();
  }
  const ocFranja = h("div", { class: "ocultos", hidden: "" });
  $("#franja").after(ocFranja);
  ordenable($("#bloques"), "sc_layout_bloques", { contOcultos: $("#ocultos-bloques"), alCambiar: () => { pintarCerebro(); } });
  ordenable($("#franja"), "sc_layout_franja", { horizontal: true, contOcultos: ocFranja });

  /* ---------- arranque ---------- */
  saludo(); pintarHoy(); pintarDiferencias(); setInterval(pintarDiferencias, 3600000);
  pintarFrase(); document.addEventListener("sc:edicion", pintarFrase);
  pintarCerebro(); cargarDivisas(); iniciarClima(false);
})();
