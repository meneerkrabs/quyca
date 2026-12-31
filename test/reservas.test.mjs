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

import { controller } from '../src/drive/control.js';
import { mobility } from '../src/game/mobility.js';

function calle() {
  const player={x:0,z:0,yaw:0,mode:'voet',vehicle:'voet'};
  const ctx={player,world:{roads:[{line:[[0,0],[50,0]],width:6}],buildings:[],areas:[],height:()=>1,onLand:x=>x>=0},
    dynamic:new Map(),bus:{on(){},emit(){}},t:(nl,es)=>es,peers:new Map(),net:{}};
  ctx.drive=controller(ctx);
  return ctx;
}
test('el taxi no cobra si no se puede subir',()=>{
  const ctx=calle(), buttons={};
  let charges=0;
  ctx.inventory={cash:10000,change(){charges++;return true;}};
  ctx.drive.taxi=()=>false;
  const m=mobility(ctx,{show(){},text(){},close(){},money:String,destinations:[{x:50,z:0,name:'Sur'}],
    button(k,f){buttons[k.split(' ')[0]]=f;return {dataset:{},classList:{add(){}}};}});
  m.menu(); buttons.Taxi(); buttons.Sur();
  assert.equal(charges,0);
});
test('entrada despejada y salida en tierra aunque no haya vía libre',()=>{
  const {drive,player:p,dynamic}=calle();
  const path=[{x:0,z:0},{x:50,z:0}];
  dynamic.set('muro',{x:0,z:0,r:3});
  assert.equal(drive.taxi(path),false);
  dynamic.clear();
  assert.equal(drive.taxi(path),false); // La parte trasera quedaría en el agua.
  path[0].x=2;
  assert.ok(drive.taxi(path));
  dynamic.set('muro',{x:0,z:0,r:3});
  drive.toggle();
  assert.equal(p.mode,'voet'); assert.ok(drive.space.dry(p));
});
