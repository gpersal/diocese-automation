import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const requireEvidence=value=>{if(!value) throw Error("reflexion_no_verificada")};
// Keep block attributes and every embed in place. Never flatten rich text.
export function replaceText(delta, previous, next) {
  requireEvidence(Array.isArray(delta?.ops) && previous?.trim() && next?.trim()===next &&
    next.length>0 && next.length<=3000 && !/[<>\r\n]/.test(next));
  const copy=structuredClone(delta);
  const matches=copy.ops.filter(op=>typeof op.insert==="string" &&
    (op.insert===previous || op.insert===previous+"\n"));
  requireEvidence(matches.length===1 && !matches[0].attributes?.link);
  matches[0].insert=next+matches[0].insert.slice(previous.length);
  return copy;
}


export async function readReflection(page,edit) {
  const url=page.url();
  requireEvidence(url.startsWith(edit.replace(/\/editar$/, "/evangelios-y-santo/evangelium/reflexion/")) &&
    /\/[a-f0-9-]{36}\/editar$/i.test(url));
  const form=page.locator("main form");
  const editor=form.locator('.ql-editor[contenteditable="true"]');
  const values=await form.evaluate(node=>[...node.querySelectorAll('input[type="hidden"]')].flatMap(input=>{
    try {
      const data=JSON.parse(input.value);
      return Array.isArray(data?.ops)?[data]:[];
    } catch {return []}
  }));
  requireEvidence(values.length===1 && await editor.count()===1);
  return {url,delta:values[0],form,editor};
}

export function fingerprint({url,delta}) {
  return createHash("sha256").update(JSON.stringify([url,delta])).digest("hex");
}

async function changeText(page,editor,actual,next) {
  const selected=await editor.evaluate((node,text)=>{
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while (walker.nextNode()) if (walker.currentNode.data===text) nodes.push(walker.currentNode);
    if (nodes.length!==1) return false;
    node.focus();
    const range=document.createRange();
    range.selectNodeContents(nodes[0]);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString()===text;
  },actual.reflection);
  requireEvidence(selected);
  await page.keyboard.insertText(next);
  await page.waitForFunction(text=>document.querySelector("main form .ql-editor")?.innerText.trim()===text,next,{timeout:3000});
}

export async function fillReflection(page,task,edit) {
  const snapshot=await readReflection(page,edit);
  const {form,editor,delta,url}=snapshot;
  requireEvidence(fingerprint(snapshot)===task.refHash);
  const author=form.locator("#dailyItemReflectionAuthor");
  requireEvidence(await author.inputValue()===task.before.author &&
    (await editor.innerText()).trim()===task.before.reflection);
  const next=task.patch.reflection;
  const expected=next?replaceText(delta,task.before.reflection,next):delta;
  if(task.patch.author) await author.fill(task.patch.author);
  if(next) await changeText(page,editor,task.before,next);
  const current=await readReflection(page,edit);
  requireEvidence(current.url===url && isDeepStrictEqual(expected,current.delta) &&
    await author.inputValue()===(task.patch.author??task.before.author));
  return {url,delta:expected,button:form.getByRole("button",{name:"Editar reflexión",exact:true})};
}

export function validateReflection(data,task,delta) {
  const keys=["0","1_dailyItemId","1_dailyItemReflectionAuthor","1_dailyItemReflectionText","1_reflectionId"];
  requireEvidence([...data.keys()].length===keys.length && keys.every(k=>data.has(k)) &&
    data.get("0")==='[null,"$K1"]' && data.get("1_dailyItemId")===task.record &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.get("1_reflectionId")) &&
    data.get("1_dailyItemReflectionAuthor")===(task.patch.author??task.before.author) &&
    isDeepStrictEqual(JSON.parse(data.get("1_dailyItemReflectionText")),delta));
}
