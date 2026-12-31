import test from 'node:test';
import assert from 'node:assert/strict';
import { sharing } from '../src/game/sharing.js';

for (const lost of ['accept','end']) test('vence el préstamo sin ride:'+lost+' aunque sigan las poses', t => {
  let now = 0;
  t.mock.method(performance,'now',()=>now);
  const player = {mode:'voertuig',vehicle:'auto',x:1,z:0,speed:0};
  const events = {}, buttons = {};
  const ctx = {player, t:(nl,es)=>es, peers:new Map([['B',{...player,mode:'voet'}]]),
    net:{id:'A',send:()=>true}, drive:{toggle(){player.mode='voet';}}, bus:{on(k,f){events[k]=f;}}};
  const ride = sharing(ctx,{show(){},close(){},button(k,f){buttons[k]=f;}});
  const msg = type => events['net:msg']({from:'B',type,data:{to:'A',kind:'loan',vehicle:'auto',token:1}});
  msg('ride:request'); buttons.Aceptar();
  assert.ok(ctx.lent);
  if (lost==='end') {
    for (now=1000; now<=12000; now+=1000) { msg('ride:alive'); ride.update(); assert.ok(ctx.lent); }
  }
  now+=10000;
  ride.update();
  assert.equal(ctx.lent,false);
});
