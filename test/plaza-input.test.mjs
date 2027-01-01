import test from 'node:test';
import assert from 'node:assert/strict';
import { controls } from '../src/drive/input.js';

test('una tecla, el giro táctil y el mando retenidos no pasan de una escena a otra', t => {
  const eventos = {}, nodos = [];
  function elemento() {
    const el = { append(){},style:{},dataset:{},classList:{toggle(){}},addEventListener(){},
      setPointerCapture(){},hasPointerCapture(){return true;},getBoundingClientRect(){return {left:0,width:80};} };
    nodos.push(el);
    return el;
  }
  const gp = { axes:[1,0,0,0],buttons:Array.from({length:12},()=>({value:0})) };
  const originales = new Map();
  function instalar(o,k,v) {
    originales.set(k,Object.getOwnPropertyDescriptor(o,k));
    Object.defineProperty(o,k,{value:v,configurable:true});
    t.after(()=>originales.get(k)? Object.defineProperty(o,k,originales.get(k)):delete o[k]);
  }
  instalar(navigator,'getGamepads',()=>[gp]);
  instalar(globalThis,'document',{createElement:elemento,head:elemento()});
  instalar(globalThis,'addEventListener',(name,fn)=>eventos[name]=fn);
  const ctx = {renderer:{domElement:elemento()},hud:elemento(),player:{mode:'voet'},t:(_,es)=>es,bus:{on(){}},input:{}};
  const poll = controls(ctx), tecla={target:{},code:'KeyW'};
  const rueda = nodos.find(el=>el.className==='drive-steer');
  rueda.onpointerdown({pointerId:1,clientX:80});
  eventos.keydown(tecla);
  gp.buttons[3].value=gp.buttons[7].value=1;
  poll(.1);
  assert.equal(ctx.input.throttle,1);
  poll.reset();
  rueda.onpointermove({pointerId:1,clientX:80});
  eventos.keydown({...tecla,repeat:true});
  poll(.1);
  assert.deepEqual([ctx.input.steer,ctx.input.throttle,ctx.input.enter],[0,0,false]);
  eventos.keyup(tecla);
  rueda.onlostpointercapture();
  gp.axes[0]=gp.buttons[3].value=gp.buttons[7].value=0;
  poll(.1);
  gp.buttons[3].value=1;
  eventos.keydown(tecla);
  poll(.1);
  assert.equal(ctx.input.enter,true);
  assert.equal(ctx.input.throttle,1);
});
