import test from 'node:test';
import assert from 'node:assert/strict';
import { servicio } from '../src/cable/linea.js';

function sala() {
  const red = new Map(), cola = [];
  for (const id of ['a','b','c']) {
    const net = {id,hostId:'a',direct(to,type,data) { cola.push(()=>red.get(to).recibir({from:id,type,data:structuredClone(data)})); }};
    const peers = new Map(['a','b','c'].filter(k=>k!==id).map(k=>[k,{mode:'voet'}]));
    const s = servicio({net,peers,player:{mode:'voet'}});
    red.set(id,{...s,net,peers,s});
  }
  return {a:red.get('a'),b:red.get('b'),c:red.get('c'),cola,entregar(){while(cola.length) cola.shift()();}};
}
test('Subir tardío no ocupa el último cupo ni antes de recibir la cancelación',()=>{
  for(const cancelarPrimero of [true,false]) {
    const {a,b,c,cola,entregar}=sala();
    a.subir(1);b.subir(1);
    const tarde=cola.shift();
    b.tick(4501);
    if(cancelarPrimero) entregar();
    tarde();
    assert.deepEqual(a.s.viaje.ids,['a']);
    if(cancelarPrimero) assert.equal(cola.length,0);
    else cola.shift(); // se perdió la cancelación
    c.subir(1);entregar();
    assert.deepEqual(a.s.viaje.ids,['a','c']);
    assert.equal(b.s.viaje,null);
  }
});
test('confirmación tardía de oferta cancelada o vencida no desplaza al tercero',()=>{
  for(const cancelar of [true,false]) {
    const {a,b,c,cola,entregar}=sala();
    a.subir(1);b.subir(1);
    cola.shift()(); // Subir
    cola.shift()(); // oferta
    const confirmar=cola.shift();
    assert.deepEqual(a.s.viaje.ids,['a']);
    if(cancelar) { b.bajar();entregar(); }
    else a.tick(4501);
    confirmar();c.subir(1);entregar();
    assert.deepEqual(a.s.viaje.ids,['a','c']);
  }
});
test('reconexión: ni el estado de otro intento ni una secuencia antigua revierten la cabina',()=>{
  const {a,b,cola,entregar}=sala();
  a.subir(1);b.subir(1);entregar();
  a.tick(250);const anterior=cola.shift();
  a.peers.delete('b');a.tick(1);b.net.hostId='b';b.tick(1);
  a.peers.set('b',{mode:'voet'});b.net.hostId='a';b.tick(1);
  b.subir(1);anterior();assert.equal(b.s.viaje,null);entregar();
  a.tick(250);const viejo=cola.shift();a.partir();entregar();
  const confirmado=b.s.viaje;assert.ok(confirmado.ms);viejo();anterior();
  assert.deepEqual(b.s.viaje,confirmado);
});
test('dos plazas, última simultánea, solo el conductor sale y nadie baja en marcha',()=>{
  const {a,b,c,entregar}=sala();
  for(const p of [a,b,c]) p.subir(1);
  entregar();
  assert.equal(a.s.viaje.ids.length,2);
  assert.equal(c.s.viaje,null);
  b.partir(); entregar(); assert.equal(a.s.viaje.ms,0);
  a.partir(); entregar(); assert.equal(b.bajar(),false);
  for(let i=0;i<32;i++) {a.tick(250);b.tick(250);entregar();}
  assert.equal(b.s.anden,1); assert.equal(b.s.viaje,null);
});
test('pérdida antes de confirmar o en viaje, incluso con entrega tardía',()=>{
  for(const confirmado of [true,false]) {
    const {a,b,entregar}=sala();
    b.subir(1);
    if(confirmado){entregar();b.partir();entregar();assert.ok(b.s.viaje.ms);}
    b.net.hostId='b'; b.tick(20); entregar();
    assert.equal(b.s.anden,0); assert.equal(b.s.viaje,null); assert.equal(b.s.pendiente,false);
    assert.equal(b.s.aviso,'perdida');
  }
});
test('cancelar la solicitud libera el cupo sin esperar el vencimiento',()=>{
  const {a,b,c,entregar}=sala();
  a.subir(1);b.subir(1);b.bajar();c.subir(1);entregar();
  assert.deepEqual(a.s.viaje.ids,['a','c']);
  assert.equal(b.s.viaje,null);
});
test('si ya salió, la orden de bajar no separa a los pasajeros',()=>{
  const {a,b,entregar}=sala();
  a.subir(1);b.subir(1);entregar();a.partir();b.bajar();entregar();
  assert.ok(b.s.viaje?.ms);
});
test('silencio en el segundo tramo conserva el último andén, no el primero',()=>{
  const {a,b,entregar}=sala();
  b.subir(1);entregar();b.partir();entregar();
  for(let i=0;i<32;i++) {a.tick(250);b.tick(250);entregar();}
  b.subir(2);entregar();b.partir();entregar();b.tick(4600);entregar();
  assert.equal(b.s.anden,1);assert.equal(b.s.aviso,'perdida');assert.equal(b.s.viaje,null);
});
