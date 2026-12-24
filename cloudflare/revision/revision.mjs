// One immutable snapshot per Actions run. All mutations happen inside one object.
const key = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const text = value => typeof value === "string" && value.length <= 320;
const filled = value => text(value) && value.trim().length > 0;
const image = value => value === "" || (typeof value === "string" && value.length <= 48000 &&
  /^data:image\/jpeg;base64,[\w+/]+=*$/.test(value));
const detail = (path, kind) => path === undefined || (text(path) &&
  path.startsWith("/espiritualidad/" + kind + "/") &&
  /^\/espiritualidad\/(?:evangelios|santos)\/(?:[0-9]+|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(path));

export function bogota(now) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(now);
}

function validDay(d, date) {
  const fingerprint = item => item.contentHash === undefined || key(item.contentHash);
  const list = values => Array.isArray(values) && values.every(text);
  return d?.date === date && [d.title, d.color, d.season, d.author, d.citation, d.passage, d.mass].every(text)
    && d.reflection === "Reflexión del día:" && typeof d.seasonal === "boolean"
    && list(d.reasons) && d.calendar && list(d.calendar.gospel) && list(d.calendar.saint)
    && text(d.calendar.status) && typeof d.calendar.day_observed === "boolean"
    && Array.isArray(d.saints) && d.saints.every(s => text(s?.name) && text(s.status))
    && (d.aci === undefined || (Array.isArray(d.aci) && d.aci.every(a => filled(a?.name) && text(a.path)
      && /^\/santo\/[0-9]+\/[a-zA-Z0-9_-]+\/?$/.test(a.path))))
    && (!d.saint || (key(d.saint.key) && fingerprint(d.saint) && text(d.saint.name) && image(d.saint.image) && detail(d.saint.detail, "santos")))
    && Array.isArray(d.options) && d.options.every(o => key(o?.key) && fingerprint(o) && text(o.name)
      && image(o.image) && text(o.reference) && typeof o.literal === "boolean" && detail(o.detail, "evangelios"));
}

export function accept(batch, previous, now) {
  if (batch?.base !== bogota(now) || typeof batch.run !== "string" || !/^[1-9]\d{0,19}$/.test(batch.run)
    || !Array.isArray(batch.days) || batch.days.length !== 7) return 400;
  const start = Date.parse(batch.base);
  if (!batch.days.every((d, i) => validDay(d, new Date(start + 86400000 * (i + 1)).toISOString().slice(0, 10)))) return 400;
  if (previous && BigInt(batch.run) <= BigInt(previous.run)) return 409;
  return 201;
}

export function ready(day) {
  return day.reasons.length === 0 && day.calendar.status === "faltante" && !day.calendar.day_observed
    && !day.calendar.gospel.length && !day.calendar.saint.length
    && [day.title, day.color, day.author, day.season, day.citation, day.passage, day.mass, day.saint?.name].every(filled)
    && day.options.length > 0 && day.options.every(o => o.literal && filled(o.reference) && filled(o.name))
    && new Set(day.options.map(o => o.reference)).size === day.options.length
    && new Set(day.options.map(o => o.key)).size === day.options.length
    && (day.options.length === 1 || day.options.every(o => o.image));
}

export function decision(batch, action, previous, actor, now) {
  const source = batch?.days.find(item => item.date === action?.date);
  const day = source && revisedDay(source,previous);
  if (!day || !actor || batch.base !== bogota(now) || batch.run !== action.run ||
      (previous?.state ?? "") !== action.previous) return null;
  if (previous?.version && previous.version !== action.version) return null;
  const existing = source.calendar.day_observed || source.calendar.status === "presente" ||
    previous?.readExisting || ["existente","creado_verificado"].includes(previous?.result);
  if (existing) {
    if (action.state !== "verificar" || action.title !== undefined ||
        ["procesando","en_cola","relevo"].includes(previous?.result)) return null;
    return {run:batch.run,date:day.date,state:"verificar",readExisting:true,actor,at:now.toISOString(),
      choice:previous?.choice || "", originalChoice:previous?.originalChoice,
      update:previous?.update, title:previous?.title, version:previous?.version};
  }
  if (previous?.state === "confirmada") return null;
  if (previous?.state === "verificar" || (previous?.state === "reintentar" && action.state !== "verificar")) return null;
  if (!ready(day) || !["confirmada", "pendiente","verificar"].includes(action.state)) return null;
  if (action.state === "pendiente" && (previous || action.choice)) return null;
  if (action.state !== "pendiente" && !day.options.some(o => o.key === action.choice)) return null;
  if (previous?.version && !previous.update?.alternatives && previous.choice !== action.choice) return null;
  if (action.title !== undefined && (action.state !== "confirmada" || !filled(action.title) ||
      /[<>\x00-\x1f]/.test(action.title))) return null;
  return { ...(action.title !== undefined ? {title:action.title.trim()} : {}), run: batch.run, date: day.date, state: action.state, choice: action.choice || "",
    ...(previous?.update ? {update:previous.update, originalChoice:previous.originalChoice || previous.choice} : {}),
    saint: day.saint.key, actor, at: now.toISOString() };
}

export function revisedDay(day, row) {
  if (!row?.update) return day;
  const {gospel, saint} = row.update;
  if (row.update.alternatives) {
    const options = [gospel,...row.update.alternatives].map(o=>({...o,key:o.detail,literal:true}));
    return {...day, options, saint:{...day.saint,...saint}, recommended:row.update.recommended,
      comparison:gospel, seasonal:!!row.update.recommended};
  }
  // Only the locked choice was refreshed. Other email variants are stale.
  const options = day.options.filter(o => o.key === row.choice).map(o => ({...o,...gospel}));
  return {...day, saint:{...day.saint,...saint}, options};
}

export function validUpdate(value) {
  if (value?.alternatives) {
    const {gospel, saint, alternatives, recommended} = value;
    if (Object.keys(value).length !== 4 || !Array.isArray(alternatives) ||
        !alternatives.length || alternatives.length > 5) return false;
    const cards = [gospel,...alternatives];
    return cards.every(g=>g?.detail && validUpdate({gospel:g,saint})) &&
      new Set(cards.map(g=>g.detail)).size === cards.length &&
      new Set(cards.map(g=>g.reference)).size === cards.length &&
      (recommended === "" || cards.some(g=>g.detail===recommended));
  }
  if (!value || Object.keys(value).sort().join() !== "gospel,saint") return false;
  return ["gospel","saint"].every(kind => validCard(value[kind],kind));
}

function validCard(item,kind) {
    return item && Object.keys(item).filter(k=>k!=="detail").sort().join() === "contentHash,image,name,reference" &&
      detail(item.detail,kind==="gospel"?"evangelios":"santos") &&
      filled(item.name) && key(item.contentHash) && !!item.image && image(item.image) &&
      (kind === "gospel" ? filled(item.reference) : item.reference === "");
}

export function decisionsFor(batch, request, saved, actor, now) {
  const { items, state, run } = request;
  if (!Array.isArray(items) || !items.length || items.length > 7 ||
      (state === "pendiente" && items.length !== 1) ||
      new Set(items.map(item => item?.date)).size !== items.length) return null;
  const records = items.map(item => decision(batch, { ...item, run, state },
    saved[item?.date], actor, now));
  return records.every(Boolean) ? records : null;
}

function completeReading(before) {
  return ["title","color","gospel","saint","author","reflection"].every(k=>before?.[k]?.trim()) &&
    before.reflection.length<=3000;
}

export function correction(batch,input,previous,actor,now) {
  const item = input.items?.[0];
  const day = batch.days.find(d=>d.date===item?.date);
  if (!day || batch.base!==bogota(now) || !Array.isArray(input.items) || input.items.length !== 1 || !actor || input.run !== batch.run ||
      item.previous !== (previous?.state || "") || item.version !== previous?.version ||
      ["en_cola","procesando","relevo"].includes(previous?.result)) return null;
  const draft = input.state === "preparar";
  if (input.publish !== !draft || !(day.calendar.day_observed || day.calendar.status==="presente" ||
      previous?.readExisting || ["existente","creado_verificado"].includes(previous?.result))) return null;
  const row = {date:day.date,actor,run:batch.run,at:now.toISOString(),state:"verificar",
    readExisting:true, edit:input.state, version:crypto.randomUUID()};
  if (draft) return [row];
  if (input.state!=="corregir" || previous?.edit!=="preparar" || previous.actor!==actor ||
      previous.result!=="existente" || !previous.version || !previous.record ||
      !Number.isFinite(Date.parse(previous.checkedAt)) || now-Date.parse(previous.checkedAt)>15*60000) return null;
  const before = previous.observed;
  const patch = item.patch;
  const field=patch && Object.keys(patch)[0];
  if (field==="saint" || field==="gospel") {
    const gospel=field==="gospel";
    const cards=gospel?previous.previews:previous.saintPreviews;
    const selected=cards?.filter(c=>c.detail===item.detail && (gospel?c.reference:c.name)===patch[field]);
    if(!completeReading(before) || Object.keys(patch).length!==1 || !previous.refHash ||
      selected?.length!==1 || before[field]===patch[field] || (gospel && !previous.canSwap)) return null;
    return [{...row,before,patch,record:previous.record,refHash:previous.refHash,card:selected[0]}];
  }
  const reflectionEdit=patch && (Object.hasOwn(patch,"reflection") || Object.hasOwn(patch,"author"));
  if (reflectionEdit && !/^[a-f0-9]{64}$/.test(previous.refHash)) return null;
  if (!completeReading(before) || !patch || !Object.keys(patch).length ||
      !Object.entries(patch).every(([k,v])=>(reflectionEdit?["author","reflection"]:["title","color"]).includes(k) &&
        filled(v) && v===v.trim() && !/[<>()\x00-\x1f]/.test(v) && v!==before[k] &&
        (k!=="color" || ["Verde","Morado","Rojo","Rosado","Negro","Azul","Blanco"].includes(v)))) return null;
  return [{...row,before,patch,refHash:previous.refHash,record:previous.record}];
}

export function validPreviews(cards,kind="gospel") {
  return Array.isArray(cards) && cards.length<=6 && cards.every(g=>g?.detail &&
    validCard(g,kind));
}
