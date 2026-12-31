import test from 'node:test';
import assert from 'node:assert/strict';
import { altura, paso, inicio, saludo } from '../src/bogota/plaza.js';
import { escenario } from '../src/bogota/escena.js';
import { Raycaster, Vector3 } from 'three';

test('la plaza usa el perfil de Bogotá en metros nacionales, sin restar dos veces el origen', () => {
  assert.equal(altura(0,0),2623.81);
  assert.equal(altura(-20,0),2622.06);
  assert.equal(altura(15,0),2625.28);
});

test('a pie se pasa junto a las empanadas y se sube hasta la fachada sin atravesarla', () => {
  const p = inicio(), mensajes = new Set();
  const scene = escenario();
  scene.updateMatrixWorld();
  const piso = scene.getObjectByName('losas');
  const origen = altura(p.x,p.z);
  for (let i=0;i<220;i++) {
    paso(p, { throttle:1 }, .1);
    mensajes.add(saludo(p));
    const r = new Raycaster(new Vector3(p.x,12,p.z), new Vector3(0,-1,0));
    assert.ok(Math.abs(r.intersectObject(piso)[0].point.y + 2624 - altura(p.x,p.z)) < .001);
  }
  assert.ok(mensajes.has('venta'));
  assert.ok(altura(p.x,p.z)>origen+1);
  assert.equal(p.x,24);
  for (let i=0;i<220;i++) paso(p,{brake:1},.1);
  assert.equal(p.x,-24);
});

test('no se atraviesan la estatua ni el carrito', () => {
  for (const [x,z] of [[0,0],[-9,-7]]) {
    const p = {...inicio(), x:x-4, z};
    for (let i=0;i<30;i++) paso(p,{ throttle:1, run:true },.1);
    assert.ok(p.x<x-1 && p.x>x-3);
  }
});

test('la visita conserva la isla, reutiliza la escena y sale si se conecta un compañero', async () => {
  const { preparar } = await import('../src/bogota/visita.js');
  const nodos = {}, renders = [];
  const panel = { querySelector: id => nodos[id] ??= {}, remove() { this.montado=false; } };
  const isla = () => {};
  const ctx = {
    hud:{append(el) { el.montado=true; }}, player:{ x:231, z:712, mode:'voertuig', busy:false },
    net:{id:'ik'}, peers:new Map(), input:{}, camera:{aspect:.46}, t:(_,es)=>es, draw:isla,
    renderer:{info:{autoReset:true},render(scene){renders.push(scene);}},
  };
  const antes = {...ctx.player};
  globalThis.document = {createElement:()=>panel};
  try {
    const entrar = await preparar(ctx);
    entrar();
    ctx.draw();
    ctx.input.throttle=1;
    for (let i=0;i<30;i++) ctx.plaza.update(.1);
    assert.match(nodos.output.textContent,/Empanadas/);
    assert.equal(ctx.plaza.camera.aspect,.46);
    assert.equal(ctx.player.busy,'plaza');
    nodos.button.onclick();
    assert.equal(ctx.draw,isla);
    assert.deepEqual(ctx.player,antes);
    entrar();
    ctx.draw();
    assert.equal(renders[0],renders[1]);
    assert.equal(ctx.plaza.p.x,-16);
    ctx.peers.set('otro',{});
    ctx.plaza.update(.1);
    assert.equal(ctx.plaza,null);
    assert.equal(panel.montado,false);
    assert.deepEqual(ctx.player,antes);
  } finally { delete globalThis.document; }
});
