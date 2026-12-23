import {chromium} from 'playwright';
import {installReadonlyGuard,loginPanelReadonly,LOGIN_URL} from './panel_manifest_probe.mjs';
import {coverage} from './tiempos_panel.mjs';
import {formatReflection} from './armado_confirmado.mjs';
const browser=await chromium.launch();
const ctx=await browser.newContext({serviceWorkers:"block",timezoneId:"America/Bogota", locale:"es-CO"});
let phase="login";
await installReadonlyGuard(ctx,()=>phase);
await ctx.routeWebSocket("**/*",s=>s.close());
const page=await ctx.newPage();
const root=new URL('/espiritualidad/dios-hoy',LOGIN_URL).href;
page.setDefaultTimeout(8000);
let stage="login";
try{
 await loginPanelReadonly(page,()=>{},2);
 phase="read";
 console.log('coverage',await coverage(page,['2026-12-26','2027-01-11']));
 stage='form';
 await page.goto(root+'/agregar?date=2026-12-30',{waitUntil:'domcontentloaded'});
 const form=page.locator('main form');
 await form.locator('.ql-editor').waitFor();
 try{await formatReflection(page,form,{reflection:"Reflexión del día:"}); console.log("formato correcto")}
 catch{
 await page.waitForTimeout(1200);
 console.log("estructura formato",await form.locator('input[name="editorContent"]').evaluate(n=>{const d=JSON.parse(n.value);return JSON.stringify(d.ops.map(o=>[o.insert?.length,Object.keys(o.attributes||{}),o.attributes?.header,o.attributes?.align]))}).catch(()=>"otro"));
 for(const css of ['.ql-header .ql-picker-label','.ql-align .ql-picker-label','button.ql-bold','button.ql-italic','input[name="editorContent"]']) console.log(css,await form.locator(css).count());
 console.log('formato',await form.locator('.ql-editor').evaluate(n=>[...n.querySelectorAll('*')].map(x=>x.tagName+':'+x.className).slice(0,8)));
 console.log('atributos',await form.locator('input[name="editorContent"]').evaluate(n=>JSON.parse(n.value).ops.map(o=>Object.keys(o.attributes||{}))).catch(()=>[]));
 process.exitCode=1;
 }
 stage='historial';
 await page.goto(root,{waitUntil:"networkidle"});
 const month=page.getByRole("button",{name:/^[a-z]+ 202[56]$/i});
 for(let i=0;i<12 && !/diciembre 2025/i.test(await month.innerText());i++){
 const name=await month.innerText();
 const prev=page.locator('main button').first();
 stage='historial '+i;
 if(!await prev.evaluate(el=>!el.form && !el.innerText.trim() && el.parentElement.innerText.includes('202'))) throw Error();
 await prev.click();
 await page.getByRole("button",{name,exact:true}).waitFor({state:"hidden"});
 }
 if(!/diciembre 2025/i.test(await month.innerText())) throw Error();
 for(const d of [26,27,28,29]){
 stage="historial dia "+d;
 await page.getByRole("button",{name:String(d),exact:true}).click();
 await page.getByText(d+' de diciembre de 2025',{exact:true}).waitFor();
 const title=await page.locator('main h4:visible').innerText();
 console.log(d,/octava.*navidad/i.test(title)?'octava':/sagrada familia/i.test(title)?'familia':'otro');
 await page.getByRole("button",{name:String(d),exact:true}).click();
 }
}catch{console.log('incompleto',stage);process.exitCode=1}finally{await browser.close()}
