import test from "node:test";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {replaceText,inspectPayload,rehearse} from "../scripts/ensayo_reflexion.mjs";

const heading={insert:"Reflexión del día:",attributes:{bold:true,italic:true}};
const delta={ops:[heading,{insert:"\n",attributes:{align:"center",header:1}},
  {insert:{video:"https://example.invalid/1"}},{insert:"\n"}]};

test("editar solo el texto conserva estilo, salto y video",()=>{
  const result=replaceText(delta,heading.insert,"Reflexión de hoy:");
  assert.deepEqual(result.ops.slice(1),delta.ops.slice(1));
  assert.deepEqual(result.ops[0].attributes,heading.attributes);
  assert.equal(result.ops[0].insert,"Reflexión de hoy:");
  assert.equal(heading.insert,"Reflexión del día:");
  assert.throws(()=>replaceText({ops:[heading,heading]},heading.insert,"Otra"));
  assert.throws(()=>replaceText(delta,heading.insert,"<img>"));
  assert.throws(()=>replaceText(delta,"Texto ajeno","Otra"));
});

test("ensayo rechaza video perdido, formato alterado o autor distinto",()=>{
  const expected={author:"Autor",delta};
  const data=new FormData();
  data.set("autor","Autor");
  data.set("contenido",JSON.stringify(delta));
  assert.deepEqual(inspectPayload(data,expected),["autor","contenido"]);
  assert.throws(()=>inspectPayload(data,{...expected,author:"Otro"}));
  for(const ops of [delta.ops.slice(0,2),[{insert:heading.insert},...delta.ops.slice(1)]]) {
    data.set("contenido",JSON.stringify({ops}));
    assert.throws(()=>inspectPayload(data,expected));
  }
});

test("formulario simulado: se conserva video y el envío no llega a la red",async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:"block"});
  let attempts=0;
  const page=await context.newPage();
  const base="https://example.invalid/dia";
  const url=base+"/evangelios-y-santo/evangelium/reflexion/12345678-1111-4444-8000-123456789012/editar";
  await context.route("**/*",async route=>{
    if (route.request().method()!=="GET" || route.request().url()!==url) {
      attempts++;
      return route.abort();
    }
    await route.fulfill({contentType:"text/html; charset=utf-8",body:`<!doctype html><main><form>
      <input id="dailyItemReflectionAuthor" name="autor" value="Autor">
      <div class="ql-editor" contenteditable="true"><h1><strong><em>Reflexión del día:</em></strong></h1></div>
      <input type="hidden" name="contenido"><button>Editar reflexión</button></form></main>
      <script>
        const ops=${JSON.stringify(delta)};
        const form=document.querySelector('form'), editor=document.querySelector('.ql-editor');
        form.contenido.value=JSON.stringify(ops);
        editor.oninput=()=>{ops.ops[0].insert=editor.textContent;form.contenido.value=JSON.stringify(ops)};
        form.onsubmit=e=>{e.preventDefault();fetch(location.href,{method:'POST',headers:{'next-action':'fixture'},
          body:new FormData(form)}).catch(()=>{})};
      </script>`});
  });
  const stub=async(pg,task,evidence)=>{
    await pg.goto(url);
    evidence.edit=base+"/editar";
    return {gospel:"Ejemplo",author:"Autor",reflection:heading.insert};
  };
  assert.deepEqual(await rehearse(page,"2026-12-01",stub),["autor","contenido"]);
  assert.equal(attempts,0);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
});
