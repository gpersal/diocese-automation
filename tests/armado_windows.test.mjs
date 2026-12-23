import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { chromium } from "playwright";
import { fill, formDiagnostic } from "../scripts/armado_confirmado.mjs";

test("clasifica avisos tardíos sin publicar texto privado ni enviar formularios", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({offline:true});
  await page.setContent('<main><form><span role="alert" hidden>Ya existe</span></form></main>');
  await page.evaluate(()=>setTimeout(()=>{
    const notice = document.createElement("div");
    notice.setAttribute("role","alert");
    notice.textContent = "Reflexión: se requieren al menos 30 caracteres. Contenido privado";
    document.body.append(notice);
  },100));
  assert.equal(await formDiagnostic(page),"validacion_reflexion");
});

test("armado aislado: formulario y JPEG reproducible entre sistemas", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({offline:true,serviceWorkers:"block"});
  page.setDefaultTimeout(4000);
  const day = {date:"2026-12-25",title:"Navidad",color:"Blanco",author:"Ejemplo",
    reflection:"Reflexión del día:",gospel:{reference:"Juan 1, 1-18"},saint:{name:"Natividad"}};
  const select = (label,value) => `<section><label>${label}</label><div><div><div><div><div>
    <input role="combobox" readonly></div></div></div></div></div>
    <span class="test-singleValue"></span><div role="option"
    onclick="this.previousElementSibling.textContent=this.textContent;this.remove()">${value}</div></section>`;
  const requests = [];
  await page.route("**/*",route=>{
    requests.push(route.request().method());
    return route.fulfill({contentType:"text/html; charset=utf-8",body:`<main><form>
    <input id="dailyItemDate" value="${day.date}">
    ${select("Evangelio del día*",day.gospel.reference)}
    ${select("Santo del día",day.saint.name)}
    ${select("Color del día",day.color)}
    <input id="dailyItemTitle"><input id="dailyItemReflectionAuthor">
    <div class="ql-toolbar" onclick="document.querySelector('.ql-editor').focus()">
      <div class="ql-header"><span class="ql-picker-label">H</span><span class="ql-picker-item" data-value="1">1</span></div>
      <div class="ql-align"><span class="ql-picker-label">A</span><span class="ql-picker-item" data-value="center">C</span></div>
      <button type="button" class="ql-bold">B</button><button type="button" class="ql-italic">I</button>
    </div>
    <input name="editorContent"><div class="ql-editor" contenteditable="true"
    oninput="this.previousElementSibling.value=JSON.stringify({ops:[{insert:this.textContent,attributes:{bold:true,italic:true}},{insert:String.fromCharCode(10),attributes:{header:1,align:'center'}}]})"></div>
    <button type="button">Agregar día</button></form></main>`});
  });
  assert.equal(await (await fill(page,day)).count(),1);
  assert.equal(await page.inputValue("#dailyItemTitle"),day.title);
  assert.deepEqual(requests,["GET"]);
  const jpeg = await page.evaluate(()=>{
    const c=document.createElement("canvas");
    c.width=320;c.height=200;
    const ctx=c.getContext("2d"), pixels=ctx.createImageData(320,200);
    for(let i=0;i<pixels.data.length;i++) pixels.data[i]=i%4===3?255:(i*17+(i>>7))%256;
    ctx.putImageData(pixels,0,0);
    return c.toDataURL("image/jpeg",0.75);
  });
  const hash = createHash("sha256").update(jpeg).digest("hex");
  if(process.env.ARMADO_JPEG_BASE === "1") appendFileSync(process.env.GITHUB_OUTPUT,"jpeg="+hash+"\n");
  if(process.env.ARMADO_JPEG_CHECK === "1") assert.equal(hash,process.env.JPEG_LINUX);
});
