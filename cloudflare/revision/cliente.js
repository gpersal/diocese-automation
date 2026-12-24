const $ = selector => document.querySelector(selector);
const el = (tag, value, cls) => {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (cls) node.className = cls;
  return node;
};
const date = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("es-CO", { ...opts, timeZone: "America/Bogota" });
const full = iso => date(iso, { dateStyle: "long" });
const run = new URLSearchParams(location.search).get("revision");
const choices = new Map();
const selected = new Set();
const choiceFor = day => choices.has(day.date) ? choices.get(day.date) : day.saved?.choice || (day.options.length === 1 ? day.options[0].key : "");
const existing = day => day.readExisting || day.calendar.day_observed || day.calendar.status === "presente" ||
  ["existente","creado_verificado"].includes(day.saved?.result);
const canCheck = day => existing(day) ? !["en_cola","procesando","relevo","incierto"].includes(day.saved?.result) : day.ready && !["confirmada","verificar"].includes(day.saved?.state) && !!choiceFor(day);
const eligible = day => !existing(day) && canCheck(day) && day.saved?.state !== "reintentar";
const saintLabel = day => day.date.endsWith("-12-25") ? "Plantilla de Navidad" :
  new Date(day.date).getUTCDay() === 0 ? "Plantilla dominical" : "Santo del día";
const stages = {
  creado_verificado: "Creado y verificado", existente: "Ya existe · sin cambios",
  ficha_no_coincide: "Revisión necesaria · sin crear",
  sin_cambios: "Verificado · sin cambios desde la última revisión",
  no_verificado: "Verificación incompleta · no se envió el alta", sin_entrega: "Orden sin acuse · revisar",
  guardado_no_confirmado: "Guardado sin confirmar · vuelve a verificar",
  incierto: "Sin resultado · comprueba el panel",
};
const failures = {
  sin_tiempo:"Falta crear el tiempo litúrgico para esta fecha en el panel",
  tiempo_multiple:"Hay tiempos litúrgicos superpuestos",
  tiempo_ilegible:"No se pudo comprobar el tiempo litúrgico",
  conexion:"La segunda máquina tampoco pudo conectar con el panel",
  sondeo:"No se pudo confirmar el acceso inicial al panel",
  navegador:"No se pudo preparar el navegador",
  acceso:"No se pudo iniciar sesión",
  abrir_formulario:"No se pudo abrir el acceso al panel",
  esperar_formulario:"No se cargaron los controles de acceso",
  enviar_formulario:"No se pudo confirmar el envío del acceso",
  esperar_sesion:"No se confirmó la sesión en el panel",
  desafio:"El panel solicitó una comprobación adicional",
  calendario:"No se pudo comprobar el calendario",
  catalogo:"No se pudo verificar el catálogo",
  miniaturas:"No se pudieron contrastar las fichas y sus imágenes",
  orden:"No se completó la comprobación previa al guardado",
  fecha:"No se pudo confirmar que la fecha siguiera libre",
  formulario:"No se pudo preparar el formulario del día",
  validacion_envio:"No se pudo validar el contenido para guardar",
};
function label(day) {
  const {state,result,backup} = day.saved || {};
  if (day.saved?.edit==="corregir" && result==="existente") return day.saved.corrected ? "Corrección verificada" : "Corrección no confirmada";
  if(day.saved?.edit==="corregir" && result==="no_verificado") return "Corrección sin verificar · revisa el panel antes de repetir";
  if (result === "guardado_no_confirmado") {
    const reason = {
      panel_rechazo_tiempo:"el panel rechazó la fecha por el tiempo litúrgico",
      panel_duplicado:"el día ya existe",
      panel_acceso:"acceso denegado",
      panel_error_accion:"acción rechazada",
      panel_excepcion_accion:"error interno del panel",
      panel_error_panel:"error del panel",
      panel_validacion:"datos no válidos",
      panel_validacion_fecha:"revisar fecha",
      panel_validacion_titulo:"revisar título",
      panel_validacion_evangelio:"revisar evangelio",
      panel_validacion_santo:"revisar santo",
      panel_validacion_color:"revisar color",
      panel_validacion_autor:"revisar autor",
      panel_validacion_reflexion:"revisar reflexión",
      sin_respuesta:"sin respuesta",respuesta_http:"respuesta no válida",ausente:"día no encontrado",
      lectura:"lectura incompleta",sin_acuse:"sin acuse",gospel:"evangelio",saint:"santo o plantilla",
      title:"título",color:"color",author:"autor",formato_reflexion:"formato de la reflexión",reflection:"reflexión"}[day.saved.phase];
    return reason ? "Guardado sin confirmar · " + reason : stages[result];
  }
  const task = day.saved?.edit==="corregir" ? "corregir" : state === "verificar" ? "verificar" : "crear";
  if (result === "en_cola") return "En cola para " + task;
  if (result === "relevo") return "Sin conexión · en cola para " + task + " con el respaldo";
  if (result === "procesando") return (task === "corregir" ? "Corrección en curso" : state === "verificar" ? "Verificación en curso" : "Armado en curso") +
    (backup ? " · segunda máquina" : "");
  return result === "no_verificado" && failures[day.saved.phase] ?
  failures[day.saved.phase] + " · no se envió el alta" :
  stages[day.saved?.result] || (day.saved?.state === "confirmada" ? "Confirmada" :
  day.saved ? "Pendiente" : day.calendar.day_observed ? "Ya existe" :
  !day.ready ? "Por revisar" : !choiceFor(day) ? "Elegir ficha" : "Lista para revisar");
}
function statusFor(day) {
  const result = day.saved?.result;
  if (["en_cola","procesando","relevo"].includes(result))
    return [day.saved.state === "verificar" ? "checking" : "building","◷"];
  if (result === "creado_verificado" || (!result && day.saved?.state === "confirmada")) return ["done","✓"];
  if (["no_verificado","sin_entrega","guardado_no_confirmado","incierto"].includes(result)) return ["error","!"];
  if (result === "existente" || day.calendar.day_observed) return ["existing","▣"];
  if (!eligible(day) || (day.saved && result !== "sin_cambios")) return ["review","?"];
  return ["available",""];
}
let week, current, pending = [], busy = false;
const dialog = $("dialog");
const confirm = $("#confirm");
const defer = $("#defer");

const panel = "https://admin.diocesisdeneiva.org";
function link(label, url, description = label) {
  const a = el("a", label, "source");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", description + " (abre otra pestaña)");
  return a;
}

function picture(item, selectable = false) {
  const card = el("div", null, "card");
  const body = selectable ? el("label") : card;
  if (selectable) card.append(body);
  if (item.image) {
    const photo = el("img");
    photo.src = item.image;
    photo.alt = "Ilustración de " + item.name;
    body.append(photo);
  } else body.append(el("span", "Sin miniatura disponible", "placeholder"));
  const name = el("strong", item.name);
  if (selectable) {
    const input = el("input");
    input.type = "radio";
    input.name = "evangelio";
    input.checked = choiceFor(current) === item.key;
    input.addEventListener("change", () => {
      choices.set(current.date, item.key);
      selected.delete(current.date);
      render(current);
      $("#change-gospel")?.focus({preventScroll:true});
    });
    name.prepend(input);
  }
  body.append(name);
  if (item.reference) body.append(el("span", item.reference, "ref"));
  const module = item.reference ? "evangelios" : "santos";
  const path = "/espiritualidad/" + module;
  const exact = item.detail?.startsWith(path + "/");
  const label = exact ? "Ver ficha en el panel" : "Abrir catálogo de " + module;
  card.append(link(label, panel + (exact ? item.detail : path), label + ": " + (item.reference || item.name)));
  return card;
}

function buttons() {
  const done = ["confirmada","verificar"].includes(current.saved?.state);
  $("#refresh").hidden = !week.publish;
  $("#refresh").disabled = busy || !canCheck(current);
  if ($("#gospel-variant")) $("#gospel-variant").disabled = busy || !current.ready || current.saved.state !== "revisar";
  const count = selected.size;
  const all = $("#all");
  const available = week.days.filter(d => eligible(d) && !d.saved);
  all.disabled = busy || !available.length;
  all.checked = !!available.length && available.every(d => selected.has(d.date));
  all.indeterminate = !all.checked && available.some(d => selected.has(d.date));
  $("#total").textContent = count === 1 ? "1 fecha seleccionada" : count + " fechas seleccionadas";
  $("#clear").hidden = !count;
  $("#clear").disabled = busy;
  $("#review").disabled = busy || !count;
  $("#review").textContent = count ? "Revisar selección (" + count + ")" : "Revisar selección";
  for (const [index, d] of week.days.entries()) {
    const row = $("nav").children[index];
    const box = row.querySelector("input");
    box.checked = selected.has(d.date);
    box.disabled = busy || !eligible(d);
    const [status, icon] = statusFor(d);
    row.dataset.status = status;
    const badge = row.querySelector(".status");
    box.hidden = !eligible(d);
    badge.hidden = !box.hidden;
    badge.textContent = icon;
    badge.title = label(d);
    box.setAttribute("aria-describedby", "state-" + d.date);
    row.querySelector("small").textContent = label(d);
    row.querySelector("button").setAttribute("aria-label", full(d.date) + ": " + label(d));
  }
  for (const radio of document.querySelectorAll(".options input")) radio.disabled = busy;
  confirm.disabled = busy || !eligible(current);
  confirm.hidden = existing(current) || count > 0;
  defer.hidden = existing(current);
  defer.disabled = busy || !current.ready || !!current.saved;
  $(".decision .actions").hidden = existing(current) ? !week.publish : !current.ready || done;
  $("#result").textContent = current.saved?.result ? label(current) :
    done ? "Aprobación registrada. El día no se ha creado." :
    current.saved ? "Pendiente. Puedes volver a revisar esta propuesta." :
    !current.ready ? "Esta fecha no admite confirmación." :
    !choiceFor(current) ? "Elige una ilustración para habilitar esta fecha." :
    selected.has(current.date) ? "Incluida en tu selección. Revisa el grupo antes de confirmar." :
    week.publish ? "Revisa los datos antes de crear el día." : "Solo se registrará tu decisión para esta fecha.";
}

function correctionForm(day,detail) {
  const saved=day.saved;
  const start=el("button","Corregir");
  start.id="edit-day";
  start.onclick=()=>save("preparar",[itemFor(day,"verificar")]);
  if (!week.publish || !canCheck(day)) return;
  if (saved?.edit==="corregir" && !["en_cola","procesando","relevo"].includes(saved.result)) detail.append(el("p",saved.corrected ?
    "Corrección verificada en el panel." : "No se confirmó la corrección. Verifica el día antes de continuar.","small"));
  detail.append(start);
  if (saved?.edit!=="preparar" || saved.result!=="existente") return;
  const before=saved.observed;
  if (!["title","color","gospel","saint","author","reflection"].every(k=>before[k]?.trim()) || before.reflection.length>3000) {
    detail.append(el("p","Lectura incompleta del día. No se puede editar.","warning"));
    return;
  }
  const form=el("section",null,"correction");
  const title=el("input"), color=el("select");
  title.value=before.title;
  title.maxLength=320;
  form.append(el("h3","Corregir · "+full(day.date)));
  for (const name of new Set([before.color,"Blanco","Rojo","Morado","Verde","Rosado","Negro","Azul"]))
    color.add(new Option(name,name));
  for (const [text,control] of [["Título del día",title],["Color del día",color]]) {
    const label=el("label",text);
    label.append(control);
    form.append(label);
  }
  const fields=[["title","Título",title],["color","Color",color]];
  if (saved.canEditReflection) {
    for(const [key,name] of [["author","Autor"],["reflection","Reflexión del día"]]) {
      const control=el("input"), label=el("label",name);
      control.value=before[key];
      control.maxLength=320;
      if (before[key].length>320 || /[\r\n]/.test(before[key])) control.disabled=true;
      label.append(control);
      fields.push([key,name,control]);
      form.append(label);
    }
    form.append(el("p","Edita título y color o autor y reflexión por separado. Solo se admite texto simple en un bloque; se conservan formato y video.","small"));
  }
  const choices=[];
  function compare(cards,assigned,labelText,key,editable) {
    if (!cards?.length) return;
    const select=el("select"), preview=el("div");
    const label=el("label",labelText+(editable?" · elegir ficha":" · solo vista previa"));
    const identity=item=>item.reference || item.name;
    select.add(new Option("Selecciona para comparar",""));
    for (const item of cards)
      select.add(new Option([item.reference,item.name].filter(Boolean).join(" · ")+
        (identity(item)===assigned?" (publicado)":""),item.detail));
    select.value=cards.find(item=>identity(item)===assigned)?.detail || "";
    if(editable) choices.push({select,cards,identity,key});
    select.onchange=()=>{
      const item=cards.find(c=>c.detail===select.value);
      preview.replaceChildren(...(item?[picture(item)]:[]));
    };
    select.onchange();
    label.append(select);
    form.append(label,preview);
  }
  if (!saved.canEditReflection) form.append(el("p","Solo título y color disponibles: no se verificó el editor de reflexión.","small"));
  compare(saved.previews,before.gospel,"Comparar evangelios","gospel",saved.canSwap);
  if(!saved.canSwap && saved.previews?.length>1) form.append(el("p","El editor no puede trasladar esta reflexión con garantías. Conserva la ficha actual y revisa en el panel.","warning"));
  compare(saved.saintPreviews,before.saint,saintLabel(day),"saint",saved.canEditReflection);
  if (saved.partial) form.append(el("p","Comparación parcial: no se pudieron mostrar todas las fichas.","warning"));
  const summary=el("div"), review=el("button","Revisar cambios"), cancel=el("button","Cancelar");
  cancel.onclick=()=>{form.remove();start.hidden=false;};
  form.oninput=()=>summary.replaceChildren();
  review.onclick=()=>{
    summary.replaceChildren();
    const patch={};
    for (const [key,label,control] of fields) {
      if (control.disabled || control.value===before[key]) continue;
      const value=control.value.trim();
      if (value===before[key]) continue;
      if (!value || /[<>()]/.test(value)) return summary.replaceChildren(el("p","Revisa el campo: "+label,"warning"));
      patch[key]=value;
      summary.append(el("p",label+": "+before[key]+" → "+value));
    }
    let detail;
    for (const {select,cards,identity,key} of choices) {
      const card=cards.find(c=>c.detail===select.value);
      if (!card || identity(card)===before[key]) continue;
      if(Object.keys(patch).length) return summary.replaceChildren(el("p","Cambia una sola asignación por vez, sin editar texto ni color.","warning"));
      detail=card.detail;
      patch[key]=identity(card);
      summary.append(el("p",(key==="gospel"?"Evangelio":"Santo")+": "+before[key]+" → "+identity(card)));
      if(key==="gospel") summary.append(el("p","Se agregará la ficha nueva y solo tras comprobarla se retirará la asociación anterior. Si el proceso se interrumpe pueden quedar ambas. No se elimina la ficha del catálogo.","warning"));
    }
    if (!Object.keys(patch).length) return summary.append(el("p","No hay cambios."));
    if ((patch.title||patch.color) && (patch.author||patch.reflection))
      return summary.replaceChildren(el("p","Guarda un solo grupo por vez.","warning"));
    const apply=el("button","Confirmar corrección");
    apply.onclick=()=>save("corregir",[{...itemFor(day,"verificar"),patch,detail}]);
    summary.append(apply);
  };
  form.append(review,cancel,summary);
  detail.append(form);
  start.hidden=true;
  start.onclick=()=>render(day);
}

function render(day) {
  current = day;
  $("#counter").textContent = week.publish
    ? week.days.filter(d => d.saved?.result === "creado_verificado").length + " de 7 fechas creadas y verificadas"
    : week.days.filter(d => d.saved?.state === "confirmada").length + " de 7 fechas confirmadas";
  const nav = $("nav");
  nav.replaceChildren();
  for (const d of week.days) {
    const row = el("div", null, "day");
    const box = el("input");
    box.type = "checkbox";
    box.setAttribute("aria-label", "Seleccionar " + full(d.date));
    box.addEventListener("change", () => {
      if (box.checked && eligible(d)) selected.add(d.date);
      else selected.delete(d.date);
      buttons();
    });
    const button = el("button");
    const weekday = date(d.date, { weekday: "long" });
    const title = el("span");
    const name = weekday.charAt(0).toUpperCase() + weekday.slice(1);
    title.append(el("span", name, "long"), el("span", name.slice(0, 3), "short"));
    const state = el("small", label(d));
    state.id = "state-" + d.date;
    title.append(state);
    button.append(el("b", d.date.slice(-2)), title);
    button.setAttribute("aria-current", String(day === d));
    button.addEventListener("click", () => {
      if (busy) return;
      render(d);
      const active = $('nav [aria-current="true"]');
      active.focus({ preventScroll: true });
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    const badge = el("span", null, "status");
    badge.setAttribute("aria-hidden","true");
    row.append(box, badge, button);
    nav.append(row);
  }
  const detail = $("#detail");
  const calendar = day.calendar;
  const observed = calendar.day_observed ? "Día registrado" :
    calendar.status === "faltante" ? "Día sin registro" : "Día sin verificar";
  const pair = el("div", null, "pair");
  pair.append(el("span", "Panel · " + (day.saved?.result ? label(day) : observed)), el("span", day.season || "Tiempo sin verificar", "small"));
  detail.replaceChildren(pair);
  if (existing(day)) {
    const actual = day.saved?.result === "existente" ? day.saved.observed : null;
    const approved = day.approved;
    detail.append(el("h3", actual ? "Última lectura del panel" : "Día registrado"));
    if (day.saved?.checkedAt) detail.append(el("p","Verificado el " +
      new Date(day.saved.checkedAt).toLocaleString("es-CO",{timeZone:"America/Bogota"})+" (Bogotá)","small"));
    if (approved && Object.keys(approved).length<6) detail.append(el("p","Solo se comparan los campos confirmados al corregir.","small"));
    if (!approved) detail.append(el("p","Sin confirmación original para comparar.","small"));
    const fields = [["title","Título"],["color","Color"],["gospel","Evangelio"],
      ["saint",saintLabel(day)],["author","Autor"],["reflection","Reflexión"]];
    const comparison = el("dl",null,"comparison");
    let changed = 0, missing = 0;
    const values = actual || approved || {gospel:calendar.gospel.join(" · "),saint:calendar.saint.join(" · ")};
    if (!actual) detail.append(el("p",approved ? "Datos confirmados al crear" : "Datos del calendario al enviar el correo","small"));
    for (const [key,title] of fields) {
      const value = values[key];
      const box = el("div",null,key==="reflection" ? "wide" : "");
      const incomplete = value === undefined || (key === "reflection" && value.endsWith("… [extracto]"));
      if (incomplete) missing++;
      box.append(el("dt",title),el("dd",value === undefined ? "Sin verificar" : value || "Sin contenido"));
      if (actual && typeof approved?.[key] === "string" && !incomplete && value.trim() !== approved[key].trim()) {
        changed++;
        box.append(el("p","Último valor aprobado: " + approved[key],"warning"));
      }
      comparison.append(box);
    }
    if (actual && approved && fields.every(([k])=>typeof approved[k]==="string") && !changed && !missing) detail.append(el("p","Coincide con lo confirmado al crear."));
    if (actual && missing) detail.append(el("p","Lectura incompleta. Los campos sin verificar no se cuentan como cambios.","small"));
    detail.append(comparison,el("p","Solo lectura: verificar no crea ni modifica el día.","small"));
    correctionForm(day,detail);
    buttons();
    return;
  }
  if (day.saved?.result === "guardado_no_confirmado")
    detail.append(el("p","La orden pudo llegar al panel. Verificar de nuevo consulta la fecha sin repetir el envío.","warning"));
  else if (!existing(day) && day.saved?.state === "reintentar")
    detail.append(el("p", "Usa Verificar de nuevo antes de confirmar. La comprobación no crea ni modifica el día.", "warning"));
  if (day.original) {
    const changes = changesFor(day);
    detail.append(el("h3","Comparación con el correo"));
    for (const change of changes) {
      detail.append(el("p",change.label,"warning"));
      const pair = el("div",null,"comparison");
      for (const [caption,item] of [["En el correo",change.before],["En el panel",change.now]]) {
        const card = picture(item);
        card.prepend(el("span",caption,"caption"));
        pair.append(card);
      }
      detail.append(pair);
    }
    if (!changes.length) detail.append(el("p","Las fichas vuelven a coincidir con el correo."));
    if (!existing(day) && day.saved.state === "revisar") detail.append(el("p","Revisa la versión actual. Solo se creará el día si vuelves a confirmar."));
  }
  if (calendar.day_observed) {
    detail.append(el("p", "Evangelio asignado: " + (calendar.gospel.join(" · ") || "No identificado")),
      el("p", saintLabel(day) + ": " + (calendar.saint.join(" · ") || "No identificado")));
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
  const multi = day.options.length > 1;
  const selector = multi && !!day.comparison;
  const comparing = multi && !selector && !choiceFor(day);
  const gospel = field("Evangelio del día", null, comparing);
  const source = el("p", null, "small");
  source.append(link("Calendario del Ordo", "https://web-ordo-colombiano.cec.org.co/liturgico"),
    " · " + (day.citation || "Sin verificar") + (day.seasonal ? " · Variante del tiempo" : ""));
  gospel.append(source);
  if (selector) {
    const label = el("label","Variante del evangelio");
    const select = el("select");
    select.id = "gospel-variant";
    select.disabled = busy || !day.ready || day.saved.state !== "revisar";
    select.add(new Option("Elige una ficha", ""));
    for (const item of day.options) {
      const hint = item.key === day.recommended ? " (recomendada)" : "";
      select.add(new Option(item.reference + " · " + item.name + hint, item.key));
    }
    select.value = choiceFor(day);
    select.onchange = () => {
      choices.set(day.date,select.value);
      selected.delete(day.date);
      render(day);
      $("#gospel-variant").focus({preventScroll:true});
    };
    label.append(select);
    gospel.append(label);
  }
  const options = el("div", null, comparing ? "options" : "");
  for (const item of day.options) {
    if (!comparing && item.key !== choiceFor(day)) continue;
    options.append(picture(item, comparing && day.ready));
  }
  gospel.append(options);
  if (!day.options.length) gospel.append(link("Abrir catálogo de evangelios", panel + "/espiritualidad/evangelios"));
  if (multi && !selector && !comparing && !day.saved?.choice && day.ready) {
    const change = el("button","Cambiar evangelio");
    change.id = "change-gospel";
    change.type = "button";
    change.addEventListener("click", () => {
      if (busy) return;
      choices.delete(day.date);
      selected.delete(day.date);
      render(day);
      $(".options input")?.focus();
    });
    gospel.append(change);
  }
  const saint = field(saintLabel(day), null, comparing);
  saint.append(el("p", day.saint ? "Ficha encontrada" : "Selección pendiente", "small"));
  if (day.saint) saint.append(picture(day.saint));
  else saint.append(link("Abrir catálogo de santos", panel + "/espiritualidad/santos"));
  for (const s of day.saints) {
    if (s.status !== "encontrado" || !day.saint) {
      saint.append(el("p", s.name + " · " + s.status.replaceAll("_", " "), "small"));
    }
  }
  const sources = el("div", null, "sources");
  const aci = "https://www.aciprensa.com";
  if (day.aci?.length) {
    sources.append(el("span", "ACI Prensa", "small"));
    for (const s of day.aci) sources.append(link(s.name, aci + s.path, "ACI Prensa: " + s.name));
  } else {
    sources.append(link("Santoral del mes en ACI Prensa", aci + "/santos/mes/" + Number(day.date.slice(5, 7))));
  }
  saint.append(sources);
  field("Autor", day.author || "Sin configurar");
  field("Reflexión del día", day.reflection);
  detail.append(list);
  buttons();
}

function fail(message) {
  $("#toolbar").hidden = true;
  $(".layout").hidden = true;
  $("#feedback").textContent = message;
  $("#feedback").hidden = false;
}

let poll;
async function load(selectedDate) {
  clearTimeout(poll);
  if (!run || !/^[1-9]\d{0,19}$/.test(run)) return fail("Abre el enlace del último correo de Dios Hoy.");
  try {
    const response = await fetch("/api/revision?revision=" + run, { cache: "no-store", redirect: "error" });
    if (response.status === 410) return fail("Esta revisión ya no está vigente. Abre el último correo de Dios Hoy.");
    if (response.status === 403) return fail("Vuelve a abrir el enlace e ingresa con la cuenta de GitHub autorizada.");
    if (!response.ok) throw Error();
    const previous = week;
    week = await response.json();
    for (const d of week.days) {
      if (previous?.days.find(old => old.date === d.date)?.saved?.version !== d.saved?.version) {
        selected.delete(d.date);
        choices.delete(d.date);
      }
    }
    if (week.run !== run) throw Error();
    if (week.publish) {
      $("footer").textContent = "Hora de Bogotá · Crear y corregir requieren confirmación. Verificar no modifica el panel.";
      $("dialog .label").textContent = "Publicación en Dios Hoy";
      $("dialog p:not(.label)").textContent = "Al confirmar se solicitará la creación en el panel. Se volverá a comprobar cada fecha y sus fichas. El resultado aparecerá aquí.";
    }
    if (week.days.some(d => ["en_cola","relevo","procesando"].includes(d.saved?.result))) {
      const refresh = () => {
        if (!busy && !dialog.open && !document.hidden) load(current.date);
        else poll = setTimeout(refresh, 15000);
      };
      poll = setTimeout(refresh, 15000);
    }
    for (const d of week.days) if (!eligible(d)) selected.delete(d.date);
    $("#range").textContent = date(week.days[0].date, {day:"numeric",month:"short"}) + " al " + full(week.days.at(-1).date);
    $("#feedback").hidden = true;
    $("#toolbar").hidden = false;
    $(".layout").hidden = false;
    render(week.days.find(d => d.date === selectedDate) || week.days.find(d => d.ready && !d.saved) || week.days[0]);
  } catch {
    fail("No se pudo leer la revisión privada. Comprueba tu acceso y vuelve a cargar la página.");
  }
}

function changesFor(day) {
  if (!day.original) return [];
  const changes = [];
  for (const [kind,name,now] of [["gospel","Evangelio",day.comparison || day.options.find(o=>o.key===choiceFor(day))],
    ["saint",saintLabel(day),day.saint]]) {
    const before = day.original[kind];
    const fields = [];
    if (before.detail !== now.detail) fields.push("otra ficha del catálogo");
    if (before.name !== now.name) fields.push(kind === "gospel" ? "título" : "nombre");
    if (before.reference !== now.reference) fields.push("cita");
    if (before.image !== now.image) fields.push("miniatura");
    if (before.contentHash !== now.contentHash) fields.push(before.contentHash ? "texto visible" : "texto sin comparación previa");
    if (fields.length) changes.push({label:name + ": " + fields.join(", "),before,now});
  }
  return changes;
}

function itemFor(day, state) {
  return { date: day.date, previous: day.saved?.state || "", version:day.saved?.version,
    choice: state !== "pendiente" ? choiceFor(day) : "" };
}

async function save(state, items) {
  if (busy || !items.length) return;
  busy = true;
  buttons();
  try {
    const response = await fetch("/api/decision", {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ run, state, items, publish: ["confirmada","corregir"].includes(state) && !!week.publish }),
    });
    if (response.status === 409) return fail("La propuesta cambió o ya tiene una decisión. Recarga antes de continuar.");
    if (response.status === 403) return fail("Sesión no válida. Recarga la página y vuelve a entrar con GitHub.");
    if (response.status === 410) return fail("Esta revisión ya no está vigente. Abre el último correo de Dios Hoy.");
    if (response.status !== 200) throw Error();
    for (const item of items) selected.delete(item.date);
    await load(current.date);
    if (state === "confirmada" && !$(".layout").hidden) {
      $("#feedback").textContent = week.publish ? "Consulta el estado de cada fecha. No repitas la solicitud." :
        (items.length === 1 ? "1 fecha confirmada" : items.length + " fechas confirmadas") +
        " en la revisión. No se modificó el panel.";
      $("#feedback").hidden = false;
    }
  } catch {
    fail("No se pudo comprobar la decisión. Recarga y revisa su estado antes de repetirla.");
  } finally {
    busy = false;
    buttons();
  }
}

function preview(days) {
  if (busy || !days.length || !days.every(eligible)) return;
  pending = days.map(d => itemFor(d, "confirmada"));
  $("#question").textContent = days.length === 1 ? "¿Confirmar esta fecha?" : "¿Confirmar estas " + days.length + " fechas?";
  $("#selection").replaceChildren();
  for (const day of days) {
    const gospel = day.options.find(o => o.key === choiceFor(day));
    const row = el("li");
    row.append(el("strong", full(day.date) + " · " + day.title), el("p", day.color + " · " + day.author, "small"),
      el("p", day.reflection, "small"));
    const cards = el("div", null, "comparison");
    for (const change of changesFor(day)) row.append(el("p",change.label,"warning"));
    const reading = picture(gospel), saint = picture(day.saint);
    reading.prepend(el("span", "Evangelio", "caption"));
    saint.prepend(el("span", saintLabel(day), "caption"));
    cards.append(reading, saint);
    if (week.publish) {
      const label = el("label","Título que se publicará");
      const input = el("input",null,"editor-title");
      input.type = "text";
      input.required = true;
      input.maxLength = 320;
      input.value = day.title;
      input.addEventListener("input",()=>input.setCustomValidity(""));
      label.append(input);
      row.append(label);
    }
    row.append(cards);
    $("#selection").append(row);
  }
  $("#approve").textContent = days.length === 1 ? "Confirmar 1 fecha" : "Confirmar " + days.length + " fechas";
  if (week.publish) $("#approve").textContent = "Confirmar y crear " + (days.length === 1 ? "1 día" : days.length + " días");
  dialog.showModal();
  dialog.scrollTop = 0;
}

$("#all").addEventListener("change", event => {
  for (const d of week.days) {
    if (eligible(d) && !d.saved) {
      if (event.target.checked) selected.add(d.date);
      else selected.delete(d.date);
    }
  }
  buttons();
});
$("#clear").addEventListener("click", () => { selected.clear(); buttons(); });
$("#review").addEventListener("click", () => preview(week.days.filter(d => selected.has(d.date))));
confirm.addEventListener("click", () => preview([current]));
$("#refresh").addEventListener("click", () => {
  if (canCheck(current)) save("verificar",[itemFor(current,"verificar")]);
});
$("#back").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  pending = [];
  $("#selection").replaceChildren();
});
$("#approve").addEventListener("click", () => {
  if (!dialog.open) return;
  const titles = [...dialog.querySelectorAll(".editor-title")];
  if (week.publish && titles.length !== pending.length) return;
  for (const [i,input] of titles.entries()) {
    const value = input.value.trim();
    if (!value || value.length > 320 || /[<>\x00-\x1f]/.test(value)) {
      input.setCustomValidity("Escribe un título de texto sin etiquetas.");
      input.reportValidity();
      return;
    }
    pending[i].title = value;
  }
  dialog.close();
  save("confirmada", pending);
});
defer.addEventListener("click", () => save("pendiente", [itemFor(current, "pendiente")]));
load();
