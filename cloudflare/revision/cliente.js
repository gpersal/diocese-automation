const $ = selector => document.querySelector(selector);
const el = (tag, value, cls) => {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (cls) node.className = cls;
  return node;
};
const date = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("es-CO", { ...opts, timeZone: "America/Bogota" });
const full = iso => date(iso, { dateStyle: "long" });
const label = day => day.saved?.state === "confirmada" ? "Confirmada" :
  day.saved ? "Pendiente" : day.calendar.day_observed ? "Ya existe" :
  !day.ready ? "Por revisar" : day.options.length > 1 ? "Elegir ficha" : "Lista para revisar";
let week, current, choice, busy = false;
const dialog = $("dialog");
const confirm = $("#confirm");
const defer = $("#defer");

function picture(item, selectable = false) {
  const card = el(selectable ? "label" : "div", null, "card");
  if (item.image) {
    const photo = el("img");
    photo.src = item.image;
    photo.alt = "Ilustración de " + item.name;
    card.append(photo);
  } else card.append(el("span", "Sin miniatura disponible", "placeholder"));
  const name = el("strong", item.name);
  if (selectable) {
    const input = el("input");
    input.type = "radio";
    input.name = "evangelio";
    input.checked = choice === item.key;
    input.addEventListener("change", () => { choice = item.key; buttons(); });
    name.prepend(input);
  }
  card.append(name);
  if (item.reference) card.append(el("span", item.reference, "ref"));
  return card;
}

function buttons() {
  const done = current.saved?.state === "confirmada";
  confirm.disabled = busy || !current.ready || !choice || done;
  defer.disabled = busy || !current.ready || !!current.saved;
  $(".actions").hidden = !current.ready || done;
  $("#result").textContent = done ? "Aprobación registrada. El día no se ha creado." :
    current.saved ? "Pendiente. Puedes volver a revisar esta propuesta." :
    !current.ready ? "Esta fecha no admite confirmación." :
    !choice ? "Elige una ilustración antes de confirmar." : "Solo se registrará tu decisión para esta fecha.";
}

function render(day) {
  current = day;
  choice = day.saved?.choice || (day.options.length === 1 ? day.options[0].key : "");
  $("#counter").textContent = week.days.filter(d => d.saved?.state === "confirmada").length + " de 7 fechas confirmadas";
  const nav = $("nav");
  nav.replaceChildren();
  for (const d of week.days) {
    const button = el("button");
    const weekday = date(d.date, { weekday: "long" });
    button.setAttribute("aria-label", weekday + " " + full(d.date) + ": " + label(d));
    const title = el("span");
    const name = weekday.charAt(0).toUpperCase() + weekday.slice(1);
    title.append(el("span", name, "long"), el("span", name.slice(0, 3), "short"));
    title.append(el("small", label(d)));
    button.append(el("b", d.date.slice(-2)), title);
    button.setAttribute("aria-current", String(day === d));
    if (!d.ready && !d.calendar.day_observed) button.dataset.warn = "";
    button.addEventListener("click", () => {
      if (busy) return;
      render(d);
      const active = $('nav [aria-current="true"]');
      active.focus({ preventScroll: true });
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    nav.append(button);
  }
  const detail = $("#detail");
  const calendar = day.calendar;
  const sunday = new Date(day.date).getUTCDay() === 0;
  const observed = calendar.day_observed ? "Día registrado" :
    calendar.status === "faltante" ? "Día sin registro" : "Día sin verificar";
  const pair = el("div", null, "pair");
  pair.append(el("span", "Panel · " + observed), el("span", day.season || "Tiempo sin verificar", "small"));
  detail.replaceChildren(pair);
  if (calendar.day_observed) {
    detail.append(el("p", "Evangelio asignado: " + (calendar.gospel.join(" · ") || "No identificado")),
      el("p", (sunday ? "Plantilla asignada: " : "Santo asignado: ") + (calendar.saint.join(" · ") || "No identificado")));
  }
  for (const reason of day.reasons) detail.append(el("p", reason, "warning"));
  const list = el("dl");
  function field(title, value, wide = false) {
    const box = el("div", null, wide ? "wide" : "");
    const dd = el("dd", value);
    box.append(el("dt", title), dd);
    list.append(box);
    return dd;
  }
  field("Título del día", null, true).append(el("h2", day.title || "Título por verificar"));
  field("Fecha", full(day.date));
  const color = field("Color del día", day.color || "Por verificar");
  if (day.color) color.prepend(el("i", null, "color " + day.color));
  const gospel = field("Evangelio del día", null, day.options.length > 1);
  gospel.append(el("p", "Ordo: " + (day.citation || "Sin verificar") +
    (day.seasonal ? " · Variante del tiempo" : ""), "small"));
  const multi = day.options.length > 1;
  const options = el("div", null, multi ? "options" : "");
  for (const item of day.options) {
    if (day.saved?.state === "confirmada" && item.key !== choice) continue;
    options.append(picture(item, multi && day.ready && day.saved?.state !== "confirmada"));
  }
  gospel.append(options);
  const saint = field(sunday ? "Plantilla dominical" : "Santo del día", null, multi);
  saint.append(el("p", day.saint ? "Ficha encontrada" : "Selección pendiente", "small"));
  if (day.saint) saint.append(picture(day.saint));
  for (const s of day.saints) {
    if (s.status !== "encontrado" || !day.saint) {
      saint.append(el("p", s.name + " · " + s.status.replaceAll("_", " "), "small"));
    }
  }
  field("Autor", day.author || "Sin configurar");
  field("Reflexión del día", day.reflection);
  detail.append(list);
  buttons();
}

function fail(message) {
  $(".layout").hidden = true;
  $("#feedback").textContent = message;
  $("#feedback").hidden = false;
}

async function load(selectedDate) {
  try {
    const response = await fetch("/api/revision", { cache: "no-store" });
    if (response.status === 410) return fail("No hay una revisión vigente para hoy. No se ha iniciado otra lectura.");
    if (!response.ok || response.redirected) throw Error();
    week = await response.json();
    $("#range").textContent = date(week.days[0].date, {day:"numeric",month:"short"}) + " al " + full(week.days.at(-1).date);
    $("#feedback").hidden = true;
    $(".layout").hidden = false;
    render(week.days.find(d => d.date === selectedDate) || week.days.find(d => d.ready && !d.saved) || week.days[0]);
  } catch {
    fail("No se pudo leer la revisión privada. Comprueba tu acceso y vuelve a cargar la página.");
  }
}

async function save(state) {
  if (busy) return;
  busy = true;
  buttons();
  try {
    const response = await fetch("/api/decision", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: current.date, run: week.run, previous: current.saved?.state || "",
        state, choice: state === "confirmada" ? choice : "" }),
    });
    if (response.status === 409) return fail("La propuesta cambió o ya tiene una decisión. Recarga antes de continuar.");
    if (!response.ok || response.redirected) throw Error();
    await load(current.date);
  } catch {
    fail("No se pudo comprobar la decisión. Recarga y revisa su estado antes de repetirla.");
  } finally {
    busy = false;
    buttons();
  }
}

confirm.addEventListener("click", () => {
  const selected = current.options.find(o => o.key === choice);
  if (!selected || !current.ready) return;
  $("#question").textContent = "¿Aprobar el " + full(current.date) + "?";
  $("#selection").textContent = [current.title, selected.reference, current.saint.name].join("\n");
  dialog.showModal();
});
$("#back").addEventListener("click", () => dialog.close());
$("#approve").addEventListener("click", () => { dialog.close(); save("confirmada"); });
defer.addEventListener("click", () => save("pendiente"));
load();
