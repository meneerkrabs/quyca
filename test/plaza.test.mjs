import test from 'node:test';
import assert from 'node:assert/strict';
import { altura, paso, inicio, saludo } from '../src/bogota/plaza.js';
import { escenario } from '../src/bogota/escena.js';
import { Raycaster, Vector3 } from 'three';
import datos from '../data/bogota/plaza.json' with { type:'json' };
import indice from '../data/teselas/indice.json' with { type:'json' };
import { abrirAlturas, leerIndice } from '../src/teselas.js';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

test('el recorte coincide con toda la cuadrícula de la tesela QTS1 distribuida', async () => {
  const ficha = leerIndice(indice).teselaEn(datos.lon,datos.lat);
  assert.equal(ficha.archivo,datos.archivo);
  assert.equal(ficha.sha256,datos.sha256);
  const bytes = await readFile('data/teselas/'+ficha.archivo);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),datos.sha256);
  const t = await abrirAlturas(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
  const {KX,KZ,lon0,lat0} = indice.marco;
  for (const [j,fila] of datos.cm.entries()) for (const [i,cm] of fila.entries()) {
    const x = KX*(datos.lon-lon0)+(i-8)*datos.paso;
    const z = KZ*(lat0-datos.lat)+(j-8)*datos.paso;
    assert.equal(Math.round(t.altura(x,z)*100),cm);
  }
});

test('el aviso del recorte acompaña al archivo y a la página distribuida', async () => {
  const html = await readFile('dist/index.html','utf8');
  assert.match(datos.aviso,/^produced using Copernicus WorldDEM-30 .*all rights reserved$/);
  assert.match(datos.exencion,/por ley o por delegación .*responsabilidad/);
  for (const campo of [datos.aviso,datos.exencion,datos.licentie]) assert.ok(html.includes(campo));
});

test('en las esquinas y a ambos lados de la diagonal se pisa la malla', () => {
  const piso = escenario().getObjectByName('losas');
  for (const x of [-24,24]) for (const z of [-24,24]) {
    const p = {...inicio(), x, z, yaw: Math.atan2(-x,-z)};
    paso(p,{throttle:1},.1);
    assert.deepEqual([p.x,p.z],[x,z]);
  }
  for (const [x,z] of [[-24,-24],[24,24],[-24,24],[24,-24],[1.3,3.69],[1.3,3.7],[1.3,3.71],[-2.2,-2.8]]) {
    const r = new Raycaster(new Vector3(x,12,z),new Vector3(0,-1,0));
    assert.ok(Math.abs(r.intersectObject(piso)[0].point.y+2624-altura(x,z))<.001);
  }
  for (const i of [0,16]) for (const j of [0,16]) assert.equal(altura(i*5-40,j*5-40),datos.cm[j][i]/100);
});

test('la plaza usa el perfil de Bogotá en metros nacionales, sin restar dos veces el origen', () => {
  assert.equal(altura(0,0),2623.83);
  assert.equal(altura(-20,0),2622.07);
  assert.equal(altura(15,0),2625.29);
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
  const nodos = {button:{focus(){ this.enFoco=true; }}}, renders = [];
  let cambios=0, vueltas=0;
  const panel = { querySelector: id => nodos[id] ??= {}, remove() { this.montado=false; } };
  const isla = () => {};
  const ctx = {
    hud:{append(el) { el.montado=true; }}, player:{ x:231, z:712, mode:'voertuig', busy:false },
    net:{id:'ik'}, peers:new Map(), input:{}, camera:{aspect:.46}, t:(_,es)=>es, draw:isla,
    drive:{source:'rental',resetInput(){ cambios++; }},
    renderer:{info:{autoReset:true},render(scene){renders.push(scene);}},
  };
  const antes = {...ctx.player};
  globalThis.document = {createElement:()=>panel};
  try {
    const entrar = await preparar(ctx);
    entrar(()=>vueltas++);
    assert.ok(nodos.button.enFoco);
    assert.match(nodos.small.textContent,/Maqueta.*aprox/);
    assert.match(nodos.small.textContent,/\d+\u00a0m$/);
    ctx.draw();
    ctx.input.throttle=1;
    for (let i=0;i<30;i++) ctx.plaza.update(.1);
    assert.match(nodos.output.textContent,/Empanadas/);
    assert.equal(ctx.plaza.camera.aspect,.46);
    assert.equal(ctx.player.busy,'plaza');
    nodos.button.onclick();
    assert.equal(vueltas,1);
    assert.equal(cambios,2);
    assert.equal(ctx.drive.source,'rental');
    assert.equal(ctx.draw,isla);
    assert.deepEqual(ctx.player,antes);
    entrar();
    ctx.draw();
    assert.equal(renders[0],renders[1]);
    assert.equal(ctx.plaza.p.x,-16);
    ctx.net.enSala = ()=>true;
    ctx.plaza.update(.1);
    assert.equal(ctx.plaza,null);
    assert.equal(panel.montado,false);
    assert.deepEqual(ctx.player,antes);
  } finally { delete globalThis.document; }
});
