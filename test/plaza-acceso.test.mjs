import test from 'node:test';
import assert from 'node:assert/strict';
import { acceso } from '../src/bogota/acceso.js';

const partida = () => ({ player:{ mode:'voertuig',speed:5 }, drive:{source:'rental',auto:{active:true,park(){this.active=false;}}}, net:{ id:'ik' }, peers:new Map() });

test('una sesión sin identidad, caída, préstamo u otra escena impiden el acceso', () => {
  const ctx = partida(), puerta = acceso(ctx);
  assert.ok(puerta.disponible());
  for (const [o,k,v] of [[ctx.net,'enSala',()=>true],[ctx.net,'id','abc'],[ctx,'netOpen',true],
    [ctx.player,'fall',.1],[ctx.player,'passenger',true],[ctx,'lent',true],[ctx,'driver','a'],
    [ctx.drive,'source','loan'],[ctx.drive,'source','taxi'],[ctx.player,'busy','interior'],
    [ctx.player,'mode','zwem'],[ctx,'plaza',{}]]) {
    const antes = o[k]; o[k] = v;
    assert.equal(puerta.disponible(),false,k);
    o[k] = antes;
  }
});

test('cancelar una carga lenta no abre una visita al volver al menú', async () => {
  const ctx = partida(), carga = Promise.withResolvers();
  let entradas=0, cierres=0;
  const puerta = acceso(ctx,()=>carga.promise);
  const entrar = () => puerta.entrar(()=>cierres++);
  const pendiente = entrar();
  puerta.cancelar();
  carga.resolve(()=>entradas++);
  await pendiente;
  assert.deepEqual([entradas,cierres],[0,0]);
  const segunda = entrar();
  ctx.net.enSala = ()=>true;
  await segunda;
  assert.deepEqual([entradas,cierres],[0,0]);
  ctx.net.enSala = ()=>false;
  assert.deepEqual([ctx.drive.auto.active,ctx.player.speed],[true,5]);
  await Promise.all([entrar(),entrar()]);
  assert.deepEqual([entradas,cierres],[1,1]);
  assert.deepEqual([ctx.drive.auto.active,ctx.player.speed],[false,0]);
});
