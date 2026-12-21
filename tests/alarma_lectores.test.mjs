import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { calendarReader, citationFromMisa, collect, edition, scriptFor } from "../scripts/alarma_ordo_calendario.mjs";

test("Sagrada Familia: comparar ambos bloques, sin mezclar evangelios distintos", () => {
  const { gospelFromMisa } = calendarReader();
  const form = "Lc 2,22-40 (forma larga) o Lc 2,22.39-40 (forma breve).";
  const first = "Sir 3 / Sal 128 / Col 3 /\n" + form + "\n\nAd libitum: Gn 15 / Sal 105 / Hb 11 /\n";
  const result = gospelFromMisa(first + form, "2026-12-27");
  assert.equal(result.citation, "Lc 2,22-40");
  assert.equal(result.reading_form, "larga");
  assert.equal(gospelFromMisa(first + "Mt 1,1-18.", "2026-12-27"), null);
  assert.equal(gospelFromMisa(first + form.replace("22-40", "22-35"), "2026-12-27"), null);
});
import { readAssignments, readDay, readWithRetry } from "../scripts/alarma_asignaciones.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadLoginForm } from "../scripts/panel_manifest_probe.mjs";
import { runPanel, probeLogin, transferAllowed } from "../scripts/alarma_panel.mjs";
import { EventEmitter } from "node:events";

test("diagnóstico GET sin datos privados distingue conexión, TLS y respuesta", async () => {
  for (const [events, reason] of [[[], "dns"], [["lookup"], "conexion"], [["lookup", "connect"], "tls"],
    [["lookup", "connect", "secureConnect"], "respuesta"]]) {
    const result = await probeLogin((url, callback) => {
      assert.equal(new URL(url).pathname, "/auth/login");
      const request = new EventEmitter();
      request.destroy = () => {};
      queueMicrotask(() => {
        const socket = new EventEmitter();
        request.emit("socket", socket);
        for (const event of events) socket.emit(event);
        request.emit("error", Object.assign(new Error("privado"), { code: "ETIMEDOUT" }));
      });
      return request;
    });
    assert.equal(result.stage, reason);
    assert.equal(result.retry, true);
    assert.equal(transferAllowed(result), true);
    assert.equal(transferAllowed({ ...result, retry: false }), false);
    assert.equal(JSON.stringify(result).includes("privado"), false);
  }
});

test("sin sesión no se siguen redirecciones ni se reintentan rechazos o desafíos", async () => {
  for (const [statusCode, challenge, retry] of [[403, false, false], [302, false, false],
    [503, true, false], [503, false, true], [200, false, false]]) {
    const result = await probeLogin((url, callback) => {
      const request = new EventEmitter();
      queueMicrotask(() => callback({ statusCode, headers: challenge ? { "cf-mitigated": "challenge" } : {},
        destroy: () => {} }));
      return request;
    });
    assert.equal(result.retry, retry);
    assert.equal(transferAllowed(result), false);
    assert.equal(result.ok, statusCode === 200 && !challenge);
  }
});

test("una sola sesión para todas las lecturas, incluso si falla el catálogo", async () => {
  const calls = [];
  const diagnostics = {};
  await runPanel({
    login: async () => calls.push("login"),
    catalogo: async () => { calls.push("catalogo"); throw new Error("dato privado"); },
    asignaciones: async () => calls.push("asignaciones"),
    busqueda: async () => calls.push("busqueda"),
    record: async (stage, result) => { diagnostics[stage] = result; },
  });
  assert.deepEqual(calls, ["login", "catalogo", "asignaciones"]);
  assert.equal(diagnostics.catalogo.reason, "lectura_no_completada");
  assert.equal(diagnostics.asignaciones.reason, "");
});

test("fallo de inicio no reenvía credenciales y preserva los intentos del GET", async () => {
  let count = 0;
  const diagnostics = {};
  await runPanel({
    login: async progress => {
      count++;
      progress("reintento_formulario_1");
      progress("reintento_formulario_2");
      progress("abrir_formulario");
      throw Object.assign(new Error("privado"), { name: "TimeoutError" });
    },
    record: async (stage, result) => { diagnostics[stage] = result; },
  });
  assert.equal(count, 1);
  assert.deepEqual(diagnostics.catalogo, { attempts: 3, reason: "login_abrir_formulario_tiempo_agotado" });
  assert.deepEqual(diagnostics.asignaciones, diagnostics.catalogo);
});

test("el calendario conserva puntuacion y rechaza variantes sin resolver", () => {
  assert.equal(citationFromMisa("Misa\nIs 7,1 / Sal 1,4 / Jn 1,6-8.19-28."), "Jn 1,6-8.19-28");
  assert.equal(citationFromMisa("Misa\nIs 7,1 / Sal Lc 1,46b-48 / 1Ts 5,16-24 /\nJn 1,6-8.19-28."), "Jn 1,6-8.19-28");
  assert.equal(citationFromMisa("Misa\nIs 7,1 / Sal 1,4 / Jn 18,1 - 19,42."), "Jn 18,1 - 19,42");
  assert.equal(citationFromMisa("Vigilia\nIs 7,1 / Sal 1,4 / Mt 1,1-25 o Mt 1,18-25."), "");
  assert.equal(citationFromMisa("Del día\nIs 52,7-10 / Sal 97 / Heb 1,1-6 / Jn 1,1-18 (forma larga) o Jn 1,1-5.9-14 (forma breve)."), "Jn 1,1-18");
  assert.equal(edition("2026-11-28").edition, "Ordo 2026");
  assert.equal(edition("2026-11-29").edition, "Ordo 2027");
});

test("la forma larga debe estar señalada y pertenecer a la misa seleccionada", () => {
  const { gospelFromMisa } = calendarReader();
  const date = "2026-12-25";
  const mass = "Misa\nDe la aurora; Gl.\nIs 62,11-12 / Sal 97 / Tt 3,4-7 / Lc 2,15-20.\n" +
    "Del día; Del día; Gl.\nIs 52,7-10 / Sal 98 / Hb 1,1-6 /\n";
  const long = "Jn 1,1-18 (forma larga)", short = "Jn 1, 1-5. 9-14 (forma breve)";
  for (const summary of [long + " o " + short, short + " o " + long]) {
    assert.deepEqual(gospelFromMisa(mass + summary + ".", date),
      { citation: "Jn 1,1-18", reading_form: "larga", summary_citation: summary, mass: "del_dia" });
    assert.equal(gospelFromMisa(mass + summary, "2026-12-24"), null);
  }
  for (const suffix of [short, long, short + " o " + short, long + " o " + long,
    "Jn 1,1-18 o Jn 1,1-5.9-14", long.replace("18", "17") + " o " + short]) {
    assert.equal(gospelFromMisa(mass + suffix, date), null);
  }
  assert.equal(gospelFromMisa(mass.replace("Del día; Del día;", "Medianoche;") + long + " o " + short, date), null);
  assert.equal(citationFromMisa("Is 1,1 / Sal 22 / Mt 1,18-25 (forma breve) o Mt 1,1-25 (forma larga)"), "Mt 1,1-25");
  assert.equal(citationFromMisa("Is 1,1 / Sal 22 / Mt 1,18-25 (forma breve)"), "");
  assert.equal(citationFromMisa("Is 1,1-6 (forma larga) o Is 1,1-2 (forma breve) / Sal 22 / Mt 1,18-25"), "Mt 1,18-25");
});

test("un desafío interrumpe la consulta sin reintentos ni citas de reemplazo", async () => {
  let requests = 0;
  const page = { goto: async () => {
    requests++;
    return { headers: () => ({ "cf-mitigated": "challenge" }), status: () => 403 };
  } };
  let result;
  await collect(page, ["2026-12-12", "2026-12-13"], async value => { result = value; });
  assert.equal(requests, 1);
  assert.deepEqual(result.items.map(row => [row.status, row.reason]),
    [["sin_verificar", "cloudflare_desafio"], ["sin_verificar", "cloudflare_desafio"]]);
});

test("un fallo de selector conserva una sola fecha y el evangelio verificado", async () => {
  let attempts = 0;
  const evidence = { day_observed: true, gospel: ["Mateo 5,13-16"], saint: [] };
  const result = await readWithRetry("2026-12-13", async () => {
    attempts++;
    throw Object.assign(new Error("santo_asignado_selector_no_confirmado"), { evidence });
  });
  assert.equal(attempts, 1);
  assert.deepEqual(result, { date: "2026-12-13", status: "sin_verificar", reason: "santo_asignado_selector_no_confirmado", attempts: 1, ...evidence });
});

test("el día de Bogotá ya puede ser hoy en el Ordo: solo la tarjeta activa, nunca sus copias", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ timezoneId: "UTC" });
  page.setDefaultTimeout(2000);
  const { selectHomeDate } = calendarReader();
  const slide = (active, day, weekday) => `<ion-slide class="${active ? "swiper-slide-active" : ""}">
    <h2 onclick="window.chosen='${active ? "activa" : "copia"}'">${day} diciembre</h2>
    <h3>${weekday}</h3></ion-slide>`;
  const home = async (day, weekday) => page.setContent(`
    <style>ion-slide, ion-col {display:block}</style>
    <app-inicio class="ion-page"><ion-header>
    ${slide(false, 16, "miércoles")}${slide(true, day, weekday)}${slide(false, 16, "miércoles")}
    </ion-header><ion-grid><h3>Próximas celebraciones</h3><ion-row>
      <ion-col onclick="window.chosen='próxima'">Miércoles 16 diciembre</ion-col>
    </ion-row></ion-grid></app-inicio>`);
  await home(16, "Miércoles");
  await selectHomeDate(page, "2026-12-16");
  assert.equal(await page.evaluate(() => window.chosen), "activa");
  await home(15, "Martes");
  await selectHomeDate(page, "2026-12-16");
  assert.equal(await page.evaluate(() => window.chosen), "próxima");
  await home(16, "Jueves");
  await assert.rejects(selectHomeDate(page, "2026-12-16"), /ordo_fecha_no_confirmada/);
});

test("el lector reutiliza solo la lista verificada y detiene la semana si volver genera un desafío", async () => {
  const base = "https://web-ordo-colombiano.cec.org.co";
  const labels = ["29 noviembre, domingo. Adviento", "17 diciembre, jueves. Adviento",
    "18 diciembre, viernes. Adviento", "19 diciembre, sábado. Adviento"];
  const dates = ["2026-12-17", "2026-12-18"];
  for (const variant of ["ok", "cambio", "desafio"]) {
    let url, opens = 0, back = 0, selected;
    const page = {
      url: () => url,
      goto: async target => {
        opens++;
        url = target;
        return { ok: () => true, headers: () => ({}), status: () => 200 };
      },
      goBack: async () => {
        back++;
        url = base + "/detalle-liturgico";
        return variant === "desafio" ? { headers: () => ({ "cf-mitigated": "challenge" }), status: () => 403 } : null;
      },
      locator: () => ({
        getByRole: (_, { name }) => ({
          first: () => ({ waitFor: async () => {} }),
          allTextContents: async () => variant === "cambio" && back && opens === 1 ? labels.slice(1) : labels,
          click: async () => {
            if (name instanceof RegExp) {
              selected = labels.find(text => name.test(text));
              url = base + "/detalle-dia-liturgico";
            } else url = base + "/detalle-liturgico";
          },
          innerText: async () => selected,
          locator: () => ({ evaluate: async () => "", innerText: async () => "Is 7,1 / Sal 1,4 / Mt 1,1-17" }),
        }),
      }),
    };
    let result;
    await collect(page, dates, async value => { result = value; });
    assert.equal(back, 1);
    assert.equal(opens, variant === "cambio" ? 2 : 1);
    assert.equal(result.items[0].heading, labels[1]);
    if (variant === "desafio") assert.equal(result.items[1].reason, "cloudflare_desafio");
    else assert.equal(result.items[1].heading, labels[2]);
  }
});

test("el 24 se distingue la feria de la vigilia sin escoger por posición", () => {
  const { candidateSeasons } = calendarReader();
  const date = "2026-12-24";
  const advent = "Tiempo de Adviento", christmas = "Tiempo de Navidad";
  const feria = "24 de diciembre, jueves. Feria privilegiada, Morado";
  const vigil = "24 Diciembre, Jueves. NACIMIENTO DEL SEÑOR (Día de precepto), Solemnidad, Blanco. EN LA VIGILIA:";
  const pair = [[advent, [feria]], [christmas, [vigil]]];
  for (const entries of [pair, [...pair].reverse()]) {
    assert.deepEqual(candidateSeasons(date, new Map(entries)), [advent]);
  }
  for (const entries of [
    [[advent, [feria, feria]], [christmas, [vigil]]],
    [[advent, [feria]], [christmas, [vigil, vigil]]],
    [[advent, [feria]], [christmas, [vigil.replace("VIGILIA", "OTRA MISA")]]],
    [[advent, [feria.replace("Morado", "Blanco")]], [christmas, [vigil]]],
  ]) assert.ok(candidateSeasons(date, new Map(entries)).length > 1);
  assert.equal(candidateSeasons("2026-12-25", new Map(pair)).length, 0);
});

test("el Triduo conserva varias celebraciones aun dentro del mismo tiempo, sin aplicar la regla del 24", () => {
  const { candidateSeasons } = calendarReader();
  const lent = "Tiempo de Cuaresma", triduum = "Triduo pascual";
  const entries = [
    [lent, ["25 Marzo, Jueves. Santo, Blanco"]],
    [triduum, ["25 Marzo, Jueves. Solemnidad, Blanco<br/>EN LA VIGILIA:",
      "26 Marzo, Viernes. Santo, Rojo", "27 Marzo, Sábado. Santo,",
      "27 Marzo, Sábado. DOMINGO DE PASCUA DE LA RESURRECCIÓN DEL SEÑOR, Solemnidad, Blanco<br/>EN LA VIGILIA:",
      "28 Marzo, Domingo. EN EL DOMINGO DE PASCUA, Blanco"]],
  ];
  for (const periods of [new Map(entries), new Map([...entries].reverse())]) {
    assert.deepEqual(candidateSeasons("2027-03-25", periods).sort(), [lent, triduum]);
    assert.deepEqual(candidateSeasons("2027-03-26", periods), [triduum]);
    assert.deepEqual(candidateSeasons("2027-03-27", periods), [triduum, triduum]);
    assert.deepEqual(candidateSeasons("2027-03-28", periods), [triduum]);
  }
});

test("el lector serializado del 24 no entrega otra cita ni sustituye la que falta", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const feria = "24 de diciembre, jueves. Feria privilegiada, Morado";
  const vigil = "24 Diciembre, Jueves. NACIMIENTO DEL SEÑOR, Solemnidad, Blanco. EN LA VIGILIA:";
  let gospel;
  await page.route("**/*", async route => {
    const path = new URL(route.request().url()).pathname;
    const pages = {
      "/liturgico": `<app-liturgico class="ion-page">
        <a href="/detalle-liturgico?adv"><h2>Tiempo de Adviento</h2></a>
        <a href="/detalle-liturgico?nav"><h2>Tiempo de Navidad</h2></a></app-liturgico>`,
      "/detalle-liturgico": `<app-detalle-liturgico class="ion-page">${route.request().url().endsWith("?adv")
        ? `<h3>29 noviembre, domingo. Adviento</h3><a href="/detalle-dia-liturgico"><h3>${feria}</h3></a>`
        : `<h3>${vigil}</h3><h3>25 diciembre, viernes. Navidad</h3>`}</app-detalle-liturgico>`,
      "/detalle-dia-liturgico": `<app-detalle-dia-liturgico class="ion-page">
        <h2>${feria}</h2><ion-content><ion-grid><div><h2>Misa</h2>
        <p>2S 7,1-5 / Sal 89 / ${gospel}</p></div></ion-grid></ion-content></app-detalle-dia-liturgico>`,
    };
    await route.fulfill({ contentType: "text/html; charset=utf-8", body: pages[path] || "" });
  });
  const run = Function("return (" + scriptFor(["2026-12-24"], true) + ")")();
  for (gospel of ["Lc 1, 67-79.", "Lc 2,1-14.", ""]) {
    const { items: [row] } = await run({ page });
    if (gospel === "Lc 1, 67-79.") {
      assert.equal(row.citation, "Lc 1, 67-79");
      assert.equal(row.season, "Tiempo de Adviento");
    } else {
      assert.equal(row.reason, "ordo_feria_de_adviento_no_confirmada");
      assert.equal(row.citation, undefined);
    }
  }
});

test("un desafío al cambiar de tiempo litúrgico impide cualquier nueva apertura", async () => {
  let requests = 0;
  const headings = ["29 noviembre, domingo. Adviento", "24 diciembre, jueves. Adviento"];
  const locator = {
    click: async () => {}, first: () => locator, waitFor: async () => {},
    getByRole: () => locator, allTextContents: async () => headings,
  };
  const page = {
    url: () => "https://web-ordo-colombiano.cec.org.co/liturgico",
    goto: async () => ++requests === 1 ? { ok: () => true, headers: () => ({}), status: () => 200 }
      : { headers: () => ({ "cf-mitigated": "challenge" }), status: () => 403 },
    locator: () => locator,
  };
  let result;
  await collect(page, ["2026-12-24", "2026-12-25"], async value => { result = value; });
  assert.equal(requests, 2);
  assert.deepEqual(result.items.map(row => row.reason), ["cloudflare_desafio", "cloudflare_desafio"]);
});

test("la carga del login reintenta GET transitorio pero no un rechazo", async () => {
  const events = [];
  const statuses = [503, 200];
  const page = { goto: async () => {
    const status = statuses.shift();
    return { status: () => status };
  } };
  assert.equal(await (await loadLoginForm(page, value => events.push(value), async () => {})).status(), 200);
  assert.deepEqual(events, ["reintento_formulario_1", "abrir_formulario"]);
  statuses.push(403, 200);
  assert.equal((await loadLoginForm(page, () => {}, async () => {})).status(), 403);
  assert.deepEqual(statuses, [200]);
});

test("si el día anterior tapa el calendario, recupera la vista sin forzar clics ni reutilizarla otra vez", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const dir = await mkdtemp(join(tmpdir(), "alarma-calendario-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const page = await browser.newPage();
  const days = [17, 18, 19];
  const dates = days.map(day => "2026-12-" + day);
  let loads = 0;
  await page.route("**/*", async route => {
    assert.equal(route.request().method(), "GET");
    loads++;
    const controls = days.map((day, i) => `<button onclick="document.getElementById('d${day}').hidden=false">${day}</button>
      <div hidden id="d${day}" style="background:white;inset:0;position:fixed">
        <p>${day} de diciembre de 2026</p>
        <a href="/espiritualidad/dios-hoy/agregar?date=${dates[i]}">Agregar día</a></div>`).join("");
    await route.fulfill({ contentType: "text/html; charset=utf-8",
      body: `<main><section><button>Diciembre 2026</button>${controls}</section></main>` });
  });
  const output = join(dir, "assignments.json");
  await readAssignments(page, output, dates);
  const { items } = JSON.parse(await readFile(output, "utf8"));
  assert.deepEqual(items.map(row => [row.date, row.status, row.attempts]), dates.map(day => [day, "faltante", 1]));
  assert.equal(loads, 3);
});

test("el lector del panel confirma alta disponible, asociación y vacío sin evidencia sin tocar formularios", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const base = "/espiritualidad/dios-hoy";
    const rel = base + "/12345678-abcd-abcd-abcd-123456789abc/evangelios-y-santo";
    const requests = [];
    let saint = '<article><h3>San Juan de la Cruz</h3></article>';
    await page.route("https://admin.diocesisdeneiva.org/**", async route => {
      const request = route.request();
      requests.push(request.method());
      const path = new URL(request.url()).pathname;
      const content = path === base ? '<section><button>Diciembre 2026</button>'
        + '<button onclick="document.querySelector(\'#existing\').hidden=false">12</button>'
        + '<button onclick="document.querySelector(\'#absent\').hidden=false">13</button>'
        + '<button onclick="document.querySelector(\'#absent\').hidden=true;document.querySelector(\'#other\').hidden=false">14</button>'
        + '<div hidden id="other"><p>14 de diciembre de 2026</p><a href="' + base + '/agregar?date=2026-12-14">Agregar d\u00eda</a></div>'
        + '<div hidden id="existing"><p>12 de diciembre de 2026</p><a href="' + rel.replace("/evangelios-y-santo", "/editar")
        + '">Editar d\u00eda</a><a href="' + rel + '/evangelium">Evangelio y santo</a></div>'
        + '<div hidden id="absent"><p>13 de diciembre de 2026</p><a href="' + base + '/agregar?date=2026-12-13">Agregar d\u00eda</a></div></section>'
        : path === rel + "/evangelium" ? '<h1>Evangelios y Santo</h1><a href="' + rel + '/sanctus">Santo</a>'
          + '<aside><h2>Evangelios disponibles</h2><button>Lucas 1,1-10</button></aside>'
          + '<section><div><h2>Evangelios actuales</h2></div><button>Mateo 5,13-16</button></section>'
          : path === rel + "/sanctus" ? '<h1>Evangelios y Santo</h1><aside><h2>Santos disponibles</h2><h3>San Pedro</h3></aside>'
            + '<section><div><h2>Santo asignado</h2></div>' + saint + '</section>' : null;
      assert.notEqual(content, null, path);
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<main>' + content + '</main>' });
    });
    assert.deepEqual(await readDay(page, "2026-12-12", [], {calendarOnly:true}), {status:"presente"});
    assert.deepEqual(await readDay(page, "2026-12-12"), {
      status: "presente", gospel: ["Mateo 5,13-16"], saint: ["San Juan de la Cruz"],
    });
    assert.equal((await readDay(page, "2026-12-13")).status, "faltante");
    const reads = requests.length;
    assert.equal((await readDay(page, "2026-12-14", [], { reuseCalendar:true })).status, "faltante");
    assert.equal(requests.length,reads);
    saint = '<form method="post"><p>Santa Lucía</p><button><span>San Pedro</span></button></form>';
    assert.deepEqual((await readDay(page, "2026-12-12")).saint, ["Santa Lucía"]);
    saint = '<form method="post"><div><strong>Lucía, virgen y mártir</strong><button>Quitar santo</button></div></form>';
    assert.deepEqual((await readDay(page, "2026-12-12")).saint, ["Lucía, virgen y mártir"]);
    saint = '<section><dl><dt>Nombre de la ficha</dt><dd>Lucía de Siracusa</dd></dl>'
      + '<form method="post"><button>Quitar santo</button></form></section>';
    assert.deepEqual((await readDay(page, "2026-12-12", ["Lucía de Siracusa", "San Pedro"])).saint,
      ["Lucía de Siracusa"]);
    saint = "";
    await assert.rejects(readDay(page, "2026-12-12"), {
      message: "santo_asignado_selector_no_confirmado",
      evidence: { day_observed: true, gospel: ["Mateo 5,13-16"], saint: [] },
    });
    saint = '<p>No se ha asignado un santo.</p>';
    assert.deepEqual((await readDay(page, "2026-12-12")).saint, []);
    assert.ok(requests.every(method => method === "GET"));
  } finally {
    await browser.close();
  }
});
