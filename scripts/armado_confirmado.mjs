import {readReflection, fingerprint, fillReflection, validateReflection} from "./correccion_reflexion.mjs";
import { coverage } from "./tiempos_panel.mjs";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readDay } from "./alarma_asignaciones.mjs";
import { probeLogin, transferAllowed } from "./alarma_panel.mjs";
import { appendFile } from "node:fs/promises";
import { readPanelIndex, readPreviewDetails } from "./panel_index_playwright.mjs";
import { control } from "./armado_api.mjs";

const root = new URL(LOGIN_URL).origin + "/espiritualidad/dios-hoy";
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone:"America/Bogota" }).format(new Date());
const id = item => item.detail.split("/").at(-1);
const createUrl = date => root + "/agregar?date=" + date;
const check = condition => { if (!condition) throw Error("evidencia_insuficiente"); };

export async function preflight(probe = probeLogin, backup = false) {
  const access = await probe();
  console.log("Sondeo del panel", access.stage, access.status, access.ms);
  if (transferAllowed(access)) return backup ? "conexion" : "relevo";
  if (access.stage === "desafio") return "desafio";
  return access.ok || (access.retry && access.stage !== "desafio");
}

const norm = s => (s || "").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
const period = s => norm(s).match(/\b(navidad|ordinario|adviento|cuaresma|triduo pascual|pascua|pascual)\b/)?.[1]?.replace(/^pascual$/,"pascua");
const passage = s => norm(s).replace(/^san\s+/,"")
  .replace(/\s*[-–—]\s*(?:tiempo\s+(?:de\s+)?)?(navidad|ordinario|adviento|cuaresma|pascua|pascual|triduo pascual)\.?$/,"")
  .replace(/[–—]/g,"-").replace(/\s/g,"").replace(/\.$/,"")
  .replace(/^mateo/,"mt").replace(/^lucas/,"lc").replace(/^juan/,"jn").replace(/^marcos/,"mc")
  .replace(/^([a-z]+),/,"$1");

function variants(day, inventory) {
  const reference = passage(day.originalReference || day.gospel.reference);
  return inventory.evangelios.filter(r => r.reference_literal && passage(r.reference) === reference);
}

export function currentRows(day, inventory) {
  const season = period(day.season);
  const sunday = new Date(day.date+"T12:00:00Z").getUTCDay() === 0;
  const selected = {};
  for (const kind of ["evangelios","santos"]) {
    const gospel = kind === "evangelios";
    const path = (gospel ? day.gospel : day.saint).detail;
    const rows = inventory[kind];
    const original = rows.filter(r => r.detail_path === path);
    if (!inventory.coverage[kind].complete || original.length > 1 || (!original.length && !(gospel && season))) return null;
    let row = original[0];
    if (gospel && season) {
      const same = variants(day, inventory);
      const tagged = same.filter(r => period(r.reference) === season);
      if (!same.length || same.length > 6) return null;
      if (day.reviewed && same.includes(row)) {
        // An explicit selection takes priority over the seasonal recommendation.
      } else if (tagged.length === 1) row = tagged[0];
      else if (same.length === 1 && period(same[0].reference)) return null;
      else if (!same.includes(row)) row = same[0];
    } else if (!gospel && sunday && season==="navidad") {
      const family = rows.filter(r=>/^(?:fiesta de )?(?:la )?sagrada familia(?: de jesus, maria y jose)?$/.test(norm(r.name)));
      const christmas = rows.filter(r=>/^domingo (?:del tiempo de |de |del tiempo |)navidad$/.test(norm(r.name)));
      const preferred = /sagrada familia/.test(norm(day.originalTitle ?? day.title)) && family.length ? family : christmas;
      if (preferred.length !== 1) return null;
      row = preferred[0];
    }
    if (!row.detail_path || row.detail_path !== "/espiritualidad/"+kind+"/"+row.admin_id) return null;
    selected[kind] = row;
  }
  return selected;
}

export function refreshCards(day, inventory) {
  const selected = currentRows(day,inventory);
  if (!selected) return null;
  const update = {};
  for (const kind of ["evangelios","santos"]) {
    const gospel = kind === "evangelios";
    const row = selected[kind];
    if (!row.content_hash || !row.preview || !(gospel ? row.reference_literal && row.reference && row.title : row.name) ||
        inventory[kind].filter(r => gospel ? r.reference === row.reference : r.name === row.name).length !== 1)
      return null;
    update[gospel ? "gospel" : "saint"] = {
      name:gospel ? row.title : row.name, reference:gospel ? row.reference : "",
      image:row.preview, contentHash:row.content_hash, detail:row.detail_path
    };
  }
  const matches = variants(day,inventory);
  if (matches.length > 1) {
    update.alternatives = [];
    for (const r of matches) {
      if (r === selected.evangelios) continue;
      if (!r.title || !r.content_hash || !r.preview || !r.reference ||
          r.detail_path !== "/espiritualidad/evangelios/"+r.admin_id ||
          inventory.evangelios.filter(other=>other.reference===r.reference).length !== 1) return null;
      update.alternatives.push({name:r.title, reference:r.reference, image:r.preview,
        contentHash:r.content_hash, detail:r.detail_path});
    }
    update.recommended = matches.filter(r=>period(r.reference) === period(day.season)).length === 1
      ? matches.find(r=>period(r.reference) === period(day.season)).detail_path : "";
  }
  return update;
}

export function unchanged(day, inventory) {
  const update = refreshCards(day, inventory);
  if (update && (day.variants || update.alternatives)) {
    const details = [update.gospel,...(update.alternatives || [])].map(r=>r.detail).sort();
    if (!isDeepStrictEqual(details,day.variants?.slice().sort())) return false;
  }
  return !!update && ["gospel","saint"].every(kind =>
    Object.entries(update[kind]).every(([k,v]) => (day[kind][k] ?? "") === v));
}

async function open(page, url) {
  const response = await page.goto(url, { waitUntil:"domcontentloaded", timeout:20000 });
  check(response?.ok() && page.url() === url);
  await page.waitForLoadState("networkidle");
}

async function choose(form, index, label, desired) {
  const box = form.getByRole("combobox").nth(index);
  const group = box.locator("../../../../../..");
  check((await group.locator("label").textContent()).trim() === label);
  await box.click();
  const opts = form.getByRole("option");
  await opts.first().waitFor();
  const values = await opts.evaluateAll(nodes => nodes.map(n => n.textContent.trim()));
  check(values.filter(value => value === desired).length === 1);
  await opts.nth(values.indexOf(desired)).click();
  check((await group.locator('[class*="-singleValue"]').textContent()).trim() === desired);
}

export function reflectionDelta(text) {
  return {ops:[{insert:text,attributes:{bold:true,italic:true}},
    {insert:"\n",attributes:{header:1,align:"center"}}]};
}

export async function fill(page, day) {
  const url = createUrl(day.date);
  await open(page, url);
  const form = page.locator("main form");
  check(await form.count() === 1 && await form.getByRole("combobox").count() === 3);
  check(await form.locator("#dailyItemDate").inputValue() === day.date);
  await choose(form, 0, "Evangelio del día*", day.gospel.reference);
  await choose(form, 1, "Santo del día", day.saint.name);
  await choose(form, 2, "Color del día", day.color);
  await form.locator("#dailyItemTitle").fill(day.title);
  await form.locator("#dailyItemReflectionAuthor").fill(day.author);
  await formatReflection(page,form,day);
  check(page.url() === url);
  return form.getByRole("button", { name:"Agregar día", exact:true });
}

async function hasFormat(editor) {
  return editor.evaluate(node => {
    const mark = node.querySelector("h1.ql-align-center strong em, h1.ql-align-center em strong");
    return !!mark && mark.textContent.trim() === node.innerText.trim();
  });
}

export async function formatReflection(page,form,day) {
  const editor = form.locator('.ql-editor[contenteditable="true"]');
  check(!(await editor.textContent()).trim() && day.reflection === "Reflexión del día:");
  await editor.click();
  const toolbar = form.locator(".ql-toolbar");
  await toolbar.locator(".ql-header .ql-picker-label").click();
  await toolbar.locator('.ql-header .ql-picker-item[data-value="1"]').click();
  await toolbar.locator(".ql-align .ql-picker-label").click();
  await toolbar.locator('.ql-align .ql-picker-item[data-value="center"]').click();
  await toolbar.locator("button.ql-bold").click();
  await toolbar.locator("button.ql-italic").click();
  check(await editor.evaluate(node=>node.contains(document.activeElement)));
  await page.keyboard.insertText(day.reflection);
  await page.waitForFunction(text => document.querySelector('main form input[name="editorContent"]')
    ?.value.includes(text), day.reflection);
  check(await hasFormat(editor));
  check((await editor.textContent()).trim() === day.reflection);

}

export async function validatePost(req, day) {
  const headers = req.headers();
  check(req.method() === "POST" && req.url() === createUrl(day.date) && headers["next-action"] &&
    headers["content-type"]?.startsWith("multipart/form-data;") && req.postDataBuffer()?.length < 16384);
  const data = await new Response(req.postDataBuffer(), { headers: {
    "Content-Type": headers["content-type"],
  }}).formData();
  const keys = ["0","1_dailyItemTitle","1_dailyItemReflectionAuthor","1_dailyItemDate","1_gospelId",
    "1_saintId","1_dailyLiturgicalColorId","1_dailyItemReflectionText"];
  check([...data.keys()].length === keys.length && keys.every(k => data.has(k)));
  const field = name => data.get("1_" + name);
  check(field("dailyItemTitle") === day.title && field("dailyItemDate") === day.date &&
    field("dailyItemReflectionAuthor") === day.author && field("gospelId") === id(day.gospel) &&
    field("saintId") === id(day.saint) && /^[1-9]\d*$/.test(field("dailyLiturgicalColorId")) &&
    isDeepStrictEqual(JSON.parse(field("dailyItemReflectionText")), reflectionDelta(day.reflection)));
}

// Never include panel messages, form contents or response bodies in Actions logs.
function category(message) {
  const text = norm(typeof message === "string" ? message : "");
  if (/tiempo liturgico|ano liturgico|periodo liturgico/.test(text)) return "rechazo_tiempo";
  if (/ya existe|duplicad|already exists|unique constraint/.test(text)) return "duplicado";
  if (/no autorizad|sesion expirada|sin permiso|unauthorized|forbidden/.test(text)) return "acceso";
  if (/obligatorio|requerido|invalido|invalid|required|minimo|al menos|demasiado corto/.test(text)) {
    const field = ["fecha","titulo","evangelio","santo","color","autor","reflexion"].find(k=>text.includes(k));
    return field ? "validacion_" + field : "validacion";
  }
  if (/error|no se pudo|fallo/.test(text)) return "error_panel";
  return "sin_indicador";
}

export async function formDiagnostic(page) {
  const notices = page.locator('[role="alert"]:visible, [role="status"]:visible, [data-sonner-toast]:visible, main form [aria-invalid="true"]:visible, main form .text-danger:visible');
  await notices.first().waitFor({timeout:2500}).catch(()=>{});
  const texts = await notices.allTextContents();
  return texts.map(category).find(code=>code !== "sin_indicador") ||
    (texts.length ? "aviso_no_clasificado" : "sin_aviso");
}

// Only log categories. HTTP 200 may carry a failed server action, not a saved day.
export function actionDiagnostic(headers, body) {
  if (headers["x-action-redirect"]) return "redireccion";
  const type = headers["content-type"] || "";
  if (type.startsWith("text/html")) return "html";
  if (!/^(application\/json|text\/x-component)\b/i.test(type)) return "otro_formato";
  let value;
  try {
    if (type.startsWith("application/json")) value = JSON.parse(body);
    else {
      const lines = body.split("\n");
      const root = lines.find(line => line.startsWith("0:"));
      const action = JSON.parse(root.slice(2)).a;
      if (typeof action === "string" && /^\$@?[0-9a-f]+$/i.test(action)) {
        const prefix = action.replace(/^\$@?/, "") + ":";
        const row = lines.find(line => line.startsWith(prefix))?.slice(prefix.length);
        if (row?.startsWith("E{")) return "excepcion_accion";
        value = JSON.parse(row);
      } else value = action;
    }
  } catch { return "sin_indicador"; }
  const message = category(value?.message || value?.error?.message || value?.error || value);
  if (message !== "sin_indicador") return message;
  if (value === false || value?.success === false || value?.ok === false || value?.error) return "error_accion";
  if (value?.success === true || value?.ok === true) return "exito_declarado";
  return "sin_indicador";
}

export function rejectsAction(code) {
  return /^(?:rechazo_tiempo$|validacion(?:_|$)|duplicado$|acceso$|error_panel$|error_accion$|excepcion_accion$)/.test(code);
}

// The context always denies mutations. This page may forward exactly one validated create.
async function submit(page, button, day, base, state, url=createUrl(day.date), validate=req=>validatePost(req,day)) {
  let handled = false;
  const gate = async route => {
    const req = route.request();
    if (req.method() !== "POST") return route.fallback();
    if (handled) {
      console.log(day.date, "POST adicional bloqueado");
      return route.abort();
    }
    handled = true;
    try {
      await validate(req);
      check(page.url() === url && today() === base && req.frame() === page.mainFrame());
    } catch { return route.abort(); }
    state.sent = true;
    const response = await route.fetch({ maxRedirects:0, maxRetries:0, timeout:20000 }).catch(() => null);
    if (!response) return route.abort();
    state.http = response.status();
    state.ack = response.ok() || state.http === 303;
    try {
      if ([307,308].includes(response.status())) return await route.abort();
      try {
        const body = await response.body();
        const code = body.length > 524288 ? "extensa" :
          actionDiagnostic(response.headers(), body.toString("utf8"));
        if (rejectsAction(code)) { state.ack = false; if (!state.rejection || code === "rechazo_tiempo") state.rejection = code; }
        console.log(day.date, day.edit ? "respuesta de edición" : "respuesta de alta", code);
      } catch { console.log(day.date, "respuesta de alta no clasificable"); }
      return await route.fulfill({ response });
    } finally { await response.dispose(); }
  };
  const dialog = async popup => {
    const code = category(popup.message());
    if (rejectsAction(code)) state.rejection = code;
    await popup.dismiss().catch(()=>{});
  };
  await page.route("**/*", gate);
  page.on("dialog", dialog);
  try {
    const completed = page.waitForResponse(r => r.url() === url && r.request().method() === "POST",
      { timeout:25000 }).catch(() => null);
    await button.click({ timeout:5000, noWaitAfter:true });
    const response = await completed;
    if (response && state.sent) {
      await response.finished().catch(()=>{});
      const code = await formDiagnostic(page).catch(()=>"no_disponible");
      if (rejectsAction(code)) { state.ack = false; if (!state.rejection || code === "rechazo_tiempo") state.rejection = code; }
      console.log(day.date, day.edit ? "formulario tras edición" : "formulario tras alta", code);
    }
  } finally { page.off("dialog", dialog); await page.unroute("**/*", gate); }
}

// Observed with the panel offline. Reject unrecognized colors instead of guessing by position.
const colorIds = new Map(Object.entries({Verde:"1",Morado:"2",Rojo:"3",Rosado:"4",Negro:"5",Azul:"6",Blanco:"7"}));

async function editPayload(req,url,limit,fields) {
  check(req.method()==="POST" && req.url()===url && req.headers()["next-action"] &&
    req.headers()["content-type"]?.startsWith("multipart/form-data;") && req.postDataBuffer()?.length<limit);
  const data=await new Response(req.postDataBuffer(),{headers:{"Content-Type":req.headers()["content-type"]}}).formData();
  const keys=["0",...fields.map(name=>"1_"+name)];
  check([...data.keys()].length===keys.length && keys.every(k=>data.has(k)) && data.get("0")==='[null,"$K1"]');
  return data;
}

export async function validateEdit(req,url,day) {
  const colorId=colorIds.get(day.patch.color ?? day.before.color);
  const data=await editPayload(req,url,16384,["dailyItemTitle","dailyItemDate","dailyLiturgicalColorId","dailyItemId"]);
  check(data.get("1_dailyItemId")===day.record && url===root+"/"+day.record+"/editar");
  check(data.get("1_dailyItemTitle")===(day.patch.title ?? day.before.title) &&
    data.get("1_dailyItemDate")===day.date && /^[1-9]\d*$/.test(colorId) &&
    data.get("1_dailyLiturgicalColorId")===colorId);
}

export async function validateLink(req,url,task,removeId) {
  check(req.method()==="POST" && req.url()===url && req.headers()["next-action"] &&
    req.headers()["content-type"]?.startsWith("multipart/form-data;") && req.postDataBuffer()?.length<16384);
  const data=await new Response(req.postDataBuffer(),{headers:{"Content-Type":req.headers()["content-type"]}}).formData();
  const key=[...data.keys()].find(k=>/^1_\$ACTION_REF_\d+$/.test(k));
  const prefix="1_$ACTION_"+key?.split("_").at(-1);
  const field=removeId?"1_dailyItemGospelReflectionId":"1_saintId";
  const keys=["0",key,prefix+":0",prefix+":1","1_$ACTION_KEY","1_dailyItemId",field];
  check(key && data.get("0")==='[null,"$K1"]' && [...data.keys()].length===keys.length && keys.every(k=>typeof data.get(k)==="string") &&
    data.get("1_dailyItemId")===task.record && data.get(field)===(removeId||id(task.card)));
}

async function literalButton(scope,text) {
  const options=scope.getByRole("button",{name:text,exact:true});
  const candidates=await options.evaluateAll(nodes=>nodes.map(n=>n.textContent.trim()));
  check(candidates.filter(v=>v===text).length===1);
  return options.nth(candidates.indexOf(text));
}

async function verifyCard(page,task) {
  const inventory=await readPanelIndex(page,{maxItems:10000,readAttempts:2});
  const gospel=!!task.patch.gospel;
  const {gospels,saints}=correctionRows(task,task.before,inventory);
  const rows=(gospel?gospels:saints).filter(r=>r.detail_path===task.card.detail);
  check(rows.length===1);
  const [row]=rows;
  await readPreviewDetails(page,inventory,[row.detail_path]);
  check(row.content_hash && row.content_hash===task.card.contentHash && row.preview===task.card.image &&
    (gospel?row.title:row.name)===task.card.name && (gospel?row.reference:row.name)===(task.patch.gospel||task.patch.saint));
}

export function transferable(delta,before) {
  return before.reflection==="Reflexión del día:" && isDeepStrictEqual(delta,reflectionDelta(before.reflection));
}

// Never detach the old relation until BOTH distinct relations have been re-read.
export async function swapSteps(add,inspect,detach) {
  if (!await add()) return false;
  if (!await inspect()) return false;
  return detach();
}

async function swapGospel(page,task,url,base,state) {
  const old=await readReflection(page,url);
  const oldId=old.url.split("/").at(-2);
  check(transferable(old.delta,task.before) && fingerprint(old)===task.refHash);
  const target=url.replace(/\/editar$/,"/evangelios-y-santo/evangelium");
  const current=()=>page.getByText("Evangelios actuales",{exact:true}).locator("..");
  async function inspectEntry(citation) {
    await open(page,target);
    await (await literalButton(current(),citation)).click();
    await page.getByText("Editar reflexión",{exact:true}).click();
    await page.locator("#dailyItemReflectionAuthor").waitFor();
    const snap=await readReflection(page,url);
    check(await snap.form.locator("#dailyItemReflectionAuthor").inputValue()===task.before.author &&
      isDeepStrictEqual(old.delta,snap.delta));
    return snap;
  }
  const add=async()=>{
    await open(page,target);
    await (await literalButton(page,task.patch.gospel)).click();
    const link=page.getByRole("link",{name:"Agregar Evangelio",exact:true});
    const dest=target+"/"+id(task.card)+"/agregar";
    check(await link.evaluate(a=>a.href)===dest);
    await open(page,dest);
    const form=page.locator("main form");
    await form.locator("#dailyItemReflectionAuthor").fill(task.before.author);
    await formatReflection(page,form,task.before);
    const first={};
    await submit(page,form.getByRole("button",{name:"Agregar Evangelio",exact:true}),task,base,first,dest,async req=>{
      const data=await editPayload(req,dest,64000,["dailyItemId","dailyItemReflectionAuthor","dailyItemReflectionText","gospelId"]);
      check(data.get("1_dailyItemId")===task.record && data.get("1_gospelId")===id(task.card) &&
        data.get("1_dailyItemReflectionAuthor")===task.before.author &&
        isDeepStrictEqual(JSON.parse(data.get("1_dailyItemReflectionText")),old.delta));
    });
    return first.sent && first.ack && !first.rejection;
  };
  const inspect=async()=>{
    const ev={};
    const both=await readDay(page,task.date,[task.before.saint],{evidence:ev});
    check(ev.edit===url && both.status==="presente" && isDeepStrictEqual(both.saint,[task.before.saint]) &&
      isDeepStrictEqual(both.gospel.sort(),[task.before.gospel,task.patch.gospel].sort()));
    const added=await inspectEntry(task.patch.gospel);
    state.expected=fingerprint(added);
    check(added.url!==old.url && fingerprint(await inspectEntry(task.before.gospel))===task.refHash);
    return true;
  };
  const detach=async()=>{
    await open(page,target);
    await literalButton(current(),task.patch.gospel);
    await (await literalButton(current(),task.before.gospel)).click();
    await submit(page,page.getByRole("button",{name:"Eliminar Evangelio",exact:true}),task,base,state,
      target,req=>validateLink(req,target,task,oldId));
    return state.ack;
  };
  await swapSteps(add,inspect,detach);
}

async function editForm(page,task,url,base,state) {
  check(url===root+"/"+task.record+"/editar");
  if(task.patch.gospel) return swapGospel(page,task,url,base,state);
  if(task.patch.saint) {
    const target=url.replace(/\/editar$/,"/evangelios-y-santo/sanctus");
    await open(page,target);
    await (await literalButton(page,task.patch.saint)).click();
    await submit(page,page.getByRole("button",{name:"Agregar Santo",exact:true}),task,base,state,target,
      req=>validateLink(req,target,task));
    return;
  }
  if (task.patch.author || task.patch.reflection) {
    const filled=await fillReflection(page,task,url);
    state.expected=fingerprint(filled);
    await submit(page,filled.button,task,base,state,filled.url,async req=>{
      const data=await editPayload(req,filled.url,64000,["dailyItemId","dailyItemReflectionAuthor","dailyItemReflectionText","reflectionId"]);
      validateReflection(data,task,filled.delta);
    });
    return;
  }
  check(url===root+"/"+task.record+"/editar");
  await open(page,url);
  const form=page.locator("main form");
  const title=form.locator("#dailyItemTitle");
  const color=form.locator('[class*="-singleValue"]');
  check(await form.count()===1 && await form.locator("#dailyItemDate").inputValue()===task.date &&
    await title.inputValue()===task.before.title && (await color.textContent()).trim()===task.before.color);
  if (task.patch.title) await title.fill(task.patch.title);
  if (task.patch.color) await choose(form,0,"Color del día",task.patch.color);
  check((await color.textContent()).trim()===(task.patch.color ?? task.before.color));
  const button=form.getByRole("button",{name:"Editar día",exact:true});
  await submit(page,button,task,base,state,url,req=>validateEdit(req,url,task));
}

// Compare the assigned cards and the expected ones, even when their citations differ.
export function correctionRows(task,before,inventory) {
  const references = new Set([before.gospel,task.expectedGospel].filter(Boolean).map(passage));
  const names = new Set([before.saint,...(task.expectedSaints || [])].filter(Boolean).map(norm));
  const candidates = (kind,match,assigned) => {
    if (!inventory.coverage[kind]?.complete) return [];
    return inventory[kind].filter(r=>r.detail_path==="/espiritualidad/"+kind+"/"+r.admin_id && match(r))
      .sort((a,b)=>Number(assigned(b))-Number(assigned(a)));
  };
  const gospels=candidates("evangelios",r=>r.reference_literal && references.has(passage(r.reference)),
    r=>r.reference===before.gospel);
  const saints=candidates("santos",r=>names.has(norm(r.name)),r=>r.name===before.saint);
  // Bound the signed result, not just the number of network requests.
  return {gospels:gospels.slice(0,6),saints:saints.slice(0,6),partial:gospels.length>6 || saints.length>6 ||
    !inventory.coverage.evangelios?.complete || !inventory.coverage.santos?.complete};
}

export async function processEdit(page,task,base,read=observedDay,write=editForm) {
  if(task.edit==="corregir" && task.card) await verifyCard(page,task);
  const evidence={};
  const before=await read(page,task,evidence);
  const record=evidence.edit?.split("/").at(-2);
  check(record && !before.absent && before.title && before.color);
  if (task.edit==="preparar" && task.verifyOnly===true) {
    const inventory=await readPanelIndex(page,{maxItems:10000,readAttempts:2});
    const {gospels,saints,partial}=correctionRows(task,before,inventory);
    await readPreviewDetails(page,inventory,[...gospels,...saints].map(r=>r.detail_path));
    const cards=(rows,gospel)=>rows.filter(r=>r.preview && r.content_hash && (gospel?r.title:r.name))
      .map(r=>({name:gospel?r.title:r.name,reference:gospel?r.reference:"",detail:r.detail_path,
        image:r.preview,contentHash:r.content_hash}));
    const previews=cards(gospels,true), saintPreviews=cards(saints,false);
    return {actual:before,record,previews,saintPreviews,refHash:evidence.refHash,canSwap:evidence.canSwap,
      partial:partial || previews.length!==gospels.length || saintPreviews.length!==saints.length};
  }
  const reflectionEdit=task.patch && ("author" in task.patch || "reflection" in task.patch);
  const association=task.patch?.saint?"saint":task.patch?.gospel?"gospel":null;
  if(association) check(task.card && task.refHash && task.refHash===evidence.refHash);
  const allowed=association?[association]:reflectionEdit?["author","reflection"]:["title","color"];
  if ((reflectionEdit || task.refHash) && (!task.refHash || task.refHash!==evidence.refHash))
    return {actual:before,record,applied:false};
  check(task.edit==="corregir" && task.verifyOnly===false && task.readExisting && base===today() &&
    task.patch && Object.keys(task.patch).length && Object.keys(task.patch).every(k=>allowed.includes(k) && typeof task.patch[k]==="string" && task.patch[k].trim()));
  const matches=(actual,expected)=>["title","color","saint","gospel","author","reflection"].every(k=>
    typeof expected[k]==="string" && actual[k]===expected[k]);
  if (task.record!==record || !matches(before,task.before)) return {actual:before,record,applied:false};
  const state={sent:false,ack:false};
  await write(page,task,evidence.edit,base,state);
  const afterEvidence={};
  const after=await read(page,task.patch.saint?{...task,saint:{name:task.patch.saint}}:task,afterEvidence);
  return {actual:after,record,applied:state.sent && state.ack && !state.rejection && afterEvidence.edit===evidence.edit &&
    (!task.refHash || reflectionEdit || task.patch.gospel || task.refHash===afterEvidence.refHash) &&
    (!(reflectionEdit || task.patch.gospel) || (!!state.expected && afterEvidence.refHash===state.expected)) &&
    matches(after,{...task.before,...task.patch})};
}

export async function observedDay(page, day, evidence={}) {
  const actual = {};
  const after = await readDay(page, day.date, [day.saint.name], { evidence })
    .catch(error => error.evidence);
  if (after?.status === "faltante") return {absent:true};
  if (!after || !(after.status === "presente" || after.day_observed)) return actual;
  if (after.status === "presente" || after.gospel.length) actual.gospel = after.gospel.join(" · ");
  if (after.status === "presente") actual.saint = after.saint.join(" · ");
  if (!evidence.edit) return actual;
  try {
    await open(page, evidence.edit);
    const form = page.locator("main form");
    check(await form.locator("#dailyItemDate").inputValue() === day.date);
    actual.title = await form.locator("#dailyItemTitle").inputValue();
    actual.color = (await form.locator('[class*="-singleValue"]').textContent()).trim();
    if (after.gospel.length !== 1) return actual;
    await open(page, evidence.edit.replace(/\/editar$/, "/evangelios-y-santo/evangelium"));
    const section = page.getByText("Evangelios actuales", { exact:true }).locator("..");
    const entry = await literalButton(section,actual.gospel);
    check((await entry.textContent()).trim() === actual.gospel);
    await entry.click();
    await page.getByText("Editar reflexión", { exact:true }).click();
    actual.author = await page.locator("main form #dailyItemReflectionAuthor").inputValue();
    const editor = page.locator("main form .ql-editor:visible");
    actual.reflection = (await editor.innerText()).trim();
    actual.formatted = await hasFormat(editor);
    if(day.edit) {
      const snap=await readReflection(page,evidence.edit);
      evidence.refHash=fingerprint(snap);
      evidence.canSwap=transferable(snap.delta,actual);
    }
  } catch { /* Missing fields are not evidence of empty fields. */ }
  return actual;
}

export function mismatch(actual, day) {
  if (actual.absent) return "ausente";
  const expected = {...day,gospel:day.gospel.reference,saint:day.saint.name};
  for (const k of ["gospel","saint","title","color","author","reflection"]) {
    if (typeof actual[k] !== "string") return "lectura";
    if (actual[k].trim() !== expected[k].trim()) return k;
  }
  return actual.formatted === true ? "" : "formato_reflexion";
}

export async function verify(page, day) {
  // Avoid racing the redirect from the form. Only GETs in the same guarded session.
  let reason = "lectura";
  for (const delay of [0, 2000]) {
    if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
    const fresh = await page.context().newPage();
    try {
      fresh.setDefaultTimeout(12000);
      reason = mismatch(await observedDay(fresh,day),day);
      if (!reason) return;
    } catch { reason = "lectura"; }
    finally { await fresh.close().catch(()=>{}); }
  }
  throw Object.assign(Error("verificacion_incompleta"),{reason});
}

export async function filterFreeDates(page, days, report, read = readDay) {
  const free = [];
  for (const day of days) {
    const status = await read(page, day.date, [], { calendarOnly:true })
      .then(result => result.status).catch(() => "sin_verificar");
    if (status === "faltante" && !day.readExisting) free.push(day);
    else await report(day, status === "presente" ? "existente" : "no_verificado");
  }
  return free;
}

export async function createDay(page, day, base, inventory, ops = { readDay, fill, submit, verify }, onFailure = () => {}) {
  if (day.readExisting) return "no_verificado";
  const state = { sent:false, ack:false };
  let stage = "fecha";
  try {
    check(base === today());
    const before = await ops.readDay(page, day.date, [], { calendarOnly:true });
    if (before.status === "presente") return "existente";
    check(before.status === "faltante" && !before.gospel.length && !before.saint.length);
    stage = "catalogo";
    if (!unchanged(day, inventory)) return "ficha_no_coincide";
    if (day.verifyOnly) return "sin_cambios";
    stage = "formulario";
    const button = await ops.fill(page, day);
    stage = "validacion_envio";
    await ops.submit(page, button, day, base, state);
  } catch { /* Re-read even after loss of the response. Never resubmit. */ }
  if (!state.sent) {
    console.log(day.date, "sin envio", stage);
    onFailure(stage);
    return "no_verificado";
  }
  let reason = "sin_acuse";
  try {
    await ops.verify(page, day);
    if (state.ack && !state.rejection) return "creado_verificado";
  } catch (error) { reason = error.reason || "lectura"; }
  console.log(day.date,"acuse HTTP",state.http || 0,"relectura",reason);
  if (state.rejection) onFailure("panel_" + state.rejection);
  else onFailure(!state.ack && reason !== "sin_acuse" ? (state.http ? "respuesta_http" : "sin_respuesta") : reason);
  return "guardado_no_confirmado";
}

export function canTransferLogin(backup, stage, error) {
  return !backup && stage === "abrir_formulario" && (error.name === "TimeoutError" ||
    /\bERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|TIMED_OUT|CONNECTION_TIMED_OUT)\b/.test(error.message));
}

export async function run({ api = control, probe = probeLogin, output = process.env.GITHUB_OUTPUT } = {}) {
  const ticket = process.env.ARMADO_TICKET;
  const machine = process.env.ARMADO_MAQUINA;
  check(["crear","respaldo"].includes(machine));
  const backup = machine === "respaldo";
  console.log("Máquina:", machine);
  check(/^[a-f0-9-]{36}$/.test(ticket));
  const { base, days } = await api("tomar", { ticket, protocol:2, backup });
  check(base === today() && days.length > 0 && days.length <= 7 &&
    new Set(days.map(d => d.date)).size === days.length && days.every(d =>
      (d.readExisting ? (d.verifyOnly === true || d.edit==="corregir" && d.verifyOnly===false) : d.author && d.author === process.env.DIOCESIS_AUTHOR_NAME?.trim()) && d.date > base &&
      /^\d{4}-\d\d-\d\d$/.test(d.date) && Date.parse(d.date) - Date.parse(base) <= 7 * 86400000));
  const results = [];
  const pending = new Set(days);
  let page, inventory;
  async function report(day, result, editResult={}) {
    const {actual:reading,...extra}=editResult;
    pending.delete(day);
    const observed = {};
    if (result === "existente") {
      const actual = reading ?? await observedDay(page, day).catch(() => ({}));
      for (const [key, value] of Object.entries(actual)) {
        if (typeof value !== "string") continue;
        if (value.length <= 320 || (key === "reflection" && value.length <= 3000)) observed[key] = value;
        else if (key === "reflection") observed[key] = value.slice(0,3000) + "… [extracto]";
      }
    }
    const update = result === "ficha_no_coincide" ? refreshCards(day, inventory) : undefined;
    await api("resultado", { ticket, date:day.date, result, observed, update, backup, ...extra,
      phase:["no_verificado","guardado_no_confirmado"].includes(result) ? stage : undefined });
    results.push(result);
    console.log(day.date, result);
  }
  let browser;
  let stage = "sondeo";
  async function transfer() {
    stage = "relevo";
    await api("relevo", { ticket });
    pending.clear();
    await appendFile(output, "relevo=true\n");
    console.log("Sin respuesta del panel. Relevo autorizado antes del inicio de sesión.");
  }
  try {
    const access = await preflight(probe, backup);
    if (access === "relevo") {
      await transfer();
      return;
    }
    if (typeof access === "string") stage = access;
    check(access === true);
    stage = "navegador";
    browser = await chromium.launch();
    const context = await browser.newContext({ locale:"es-CO", timezoneId:"America/Bogota",
      viewport:{ width:1400, height:900 }, serviceWorkers:"block" });
    let phase = "login";
    await installReadonlyGuard(context, () => phase);
    await context.routeWebSocket("**/*", socket => socket.close());
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    stage = "acceso";
    await loginPanelReadonly(page, progress => {
      console.log("Acceso:", progress);
      stage = progress.startsWith("reintento_formulario") ? "abrir_formulario" :
        progress === "carga_tardia" ? "esperar_formulario" : progress;
    }, 2);
    phase = "read";
    stage = "calendario";
    if (days.some(d=>d.edit)) {
      check(days.length===1 && days[0].readExisting===true);
      const output=await processEdit(page,days[0],base);
      await report(days[0],"existente",output);
      return;
    }
    const free = await filterFreeDates(page, days, report);
    if (!free.length) {
      check(results.every(r => r === "existente"));
      return;
    }
    stage = "tiempo_ilegible";
    const times = await coverage(page, free.map(day=>day.date));
    for (const day of free) {
      if (times[day.date] === "ok") continue;
      stage = times[day.date] || "tiempo_ilegible";
      console.log(day.date, stage);
      await report(day,"no_verificado");
    }
    stage = "catalogo";
    inventory = await readPanelIndex(page, { maxItems:10000, readAttempts:2 });
    stage = "miniaturas";
    await readPreviewDetails(page, inventory, free.flatMap(d =>
      [...Object.values(currentRows(d,inventory) || {}), ...variants(d,inventory).slice(0,6)].map(row=>row.detail_path)));
    stage = "orden";
    for (const day of free) {
      if (!pending.has(day)) continue;
      stage = "orden";
      const result = await createDay(page, day, base, inventory, undefined, failed => { stage = failed; });
      await report(day, result);
      stage = "orden";
      if (result === "guardado_no_confirmado") break;
    }
  } catch (error) {
    console.error("Etapa interrumpida:", stage, error?.name === "TimeoutError" ? "tiempo agotado" : "sin confirmar");
    if (canTransferLogin(backup, stage, error)) {
      await transfer();
      return;
    }
    throw error;
  } finally {
    await browser?.close().catch(() => {});
    for (const day of pending) await report(day, "no_verificado");
  }
  check(results.every(r => ["creado_verificado","existente","ficha_no_coincide","sin_cambios"].includes(r)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error("Orden incompleta. Consulta el resultado por fecha en la revisión privada. No repitas la ejecución.");
    process.exitCode = 1;
  });
}
