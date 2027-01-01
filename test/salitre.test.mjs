import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore} from '../src/game/state.js';
import {operar,siguiente} from '../src/salitre/tiquete.js';
import {grupo} from '../src/salitre/grupo.js';

test('el anuncio de llegada no reemplaza el voto directo de otro pasajero',()=>{
  let anuncio;
  const net={id:'b',hostId:'a',send:(type,data)=>anuncio=data};
  const g=grupo({net,peers:new Map([['a',{}],['c',{}]])},'villa:960',198);
  g.tick(.5);
  const firmas=[crypto.randomUUID(),anuncio.id,crypto.randomUUID()];
  const recibir=(from,datos={})=>g.recibir({type:'salitre:bus',from,data:{ruta:'villa:960',id:firmas[from==='a'?0:2],grupo:firmas,avance:1,...datos}});
  recibir('a');recibir('c');recibir('a');g.votar();
  recibir('a',{fin:true,voto:true});
  assert.ok(!g.fin);
  recibir('c',{voto:true});
  assert.ok(g.fin);
});

test('una pestaña suspendida no salta el trayecto colectivo',()=>{
  const net={id:'a',hostId:'a',send(){}};
  const g=grupo({net,peers:new Map([['b',{}]])},'villa:960',198);
  g.tick(300);
  assert.ok(g.pausa&&!g.fin);
});

test('no se salta por duplicado ni se hereda un voto al cambiar de anfitrión',()=>{
  const cola=[];
  const clientes=['a','b','c'].map(id=>{
    const net={id,hostId:'a',send:(type,data)=>cola.push({from:id,type,data:structuredClone(data)})};
    const peers=new Map(['a','b','c'].filter(x=>x!==id).map(x=>[x,{}]));
    return {net,peers,g:grupo({net,peers},'salitre:600',192)};
  });
  function paso(){
    for(const c of clientes)c.g.tick(.5);
    for(const msg of cola.splice(0)) for(const c of clientes) if(c.net.id!==msg.from)c.g.recibir(msg);
  }
  for(let i=0;i<8;i++)paso();
  const [a,b,c]=clientes;
  assert.ok(a.g.avance>0);
  a.g.votar(); b.g.votar(); b.g.votar(); paso(); paso();
  assert.equal(a.g.votos,2);
  assert.ok(!c.g.fin);
  b.net.hostId='b'; paso();
  assert.ok(b.g.pausa && !b.g.fin);
  assert.equal(b.g.votos,0);
});

test('una compra, cambio sin recargo, llegada y regreso',()=>{
  const s=fresh(); s.cash=100000;
  assert.ok(operar(s,'comprar'));
  const id=s.pasaje.id;
  assert.equal(s.pasaje.salida,600);
  assert.ok(!operar(s,'comprar'));
  assert.ok(!operar(s,'cambiar'));
  assert.ok(operar(s,'perder'));
  assert.ok(!operar(s,'subir'));
  assert.ok(operar(s,'cambiar'));
  assert.equal(s.pasaje.salida,690);
  assert.equal(s.pasaje.id,id);
  assert.equal(s.cash,51000);
  assert.ok(operar(s,'subir'));
  const v=restore(JSON.parse(JSON.stringify(s)));
  assert.throws(()=>restore({...v,ledger:[]}));
  assert.throws(()=>restore({...v,pasaje:{...v.pasaje,salida:691}}));
  assert.ok(operar(v,'llegar'));
  assert.ok(!operar(v,'llegar'));
  assert.equal(v.terminal,'villa');
  assert.ok(operar(v,'comprar'));
  assert.equal(v.pasaje.salida,960);
  assert.notEqual(v.pasaje.id,id);
  assert.ok(operar(v,'subir') && operar(v,'llegar'));
  assert.equal(v.terminal,'salitre');
  assert.equal(v.cash,4000);
  assert.ok(!operar(v,'comprar'));
  assert.equal(siguiente('villa',1041),1710);
});
