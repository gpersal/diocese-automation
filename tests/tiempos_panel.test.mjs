import test from 'node:test';
import assert from 'node:assert/strict';
import {cycle, periods, coverage, coverageWarning} from '../scripts/tiempos_panel.mjs';
import {actionDiagnostic, rejectsAction} from '../scripts/armado_confirmado.mjs';

const advent = 'Adviento 29 nov 2026 al 24 dic 2026 Eliminar';
const christmas = 'Navidad 25 dic 2026 al 10 ene 2027 Eliminar';
function page(text) {
  let current;
  const item = {first:()=>item, waitFor:async()=>{},innerText:async()=>text};
  return {getByRole:()=>item,locator:()=>item,url:()=>current,
    goto:async url=>{current=url;return {ok:()=>true}}};
}
test('cambio de año en el primer domingo de Adviento',()=>{
  assert.deepEqual(['2026-11-28','2026-11-29','2027-11-27','2027-11-28'].map(cycle),[2026,2027,2027,2028]);
});
test('alerta de cobertura a 14 días e inclusión de los extremos',async()=>{
  assert.match(await coverageWarning(page(advent),'2026-12-11'),/2026-12-25/);
  assert.equal(await coverageWarning(page(advent),'2026-12-10'),'');
  assert.equal(await coverageWarning(page(advent+' '+christmas),'2026-12-23'),'');
  const dates=['2026-12-25','2026-12-26','2027-01-10','2027-01-11'];
  assert.deepEqual(Object.values(await coverage(page(christmas),dates)),['ok','ok','ok','sin_tiempo']);
});
test('no confundir error de lectura, solapamiento y hueco',async()=>{
  assert.throws(()=>periods('31 feb 2027 al 4 mar 2027 Eliminar'));
  for(const [s,reason] of [[advent,'sin_tiempo'],['Error','tiempo_ilegible'],[christmas+' '+christmas,'tiempo_multiple']])
    assert.equal((await coverage(page(s),['2026-12-26']))['2026-12-26'],reason);
});
test('no se expone el texto del rechazo',()=>{
  const code=actionDiagnostic({'content-type':'application/json'},JSON.stringify({message:'No existe tiempo litúrgico para esta fecha privada'}));
  assert.equal(code,'rechazo_tiempo');
  assert.ok(rejectsAction(code));
});
