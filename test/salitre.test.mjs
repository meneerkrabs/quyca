import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore} from '../src/game/state.js';
import {operar,siguiente,rutas} from '../src/salitre/tiquete.js';
import {grupo} from '../src/salitre/grupo.js';
import {compromiso,verificar} from '../src/salitre/acta.js';

test('no se anuncia la llegada si falla la escritura; se puede reintentar',async()=>{
  let disponible=false;
  const g=await grupo({net:{id:'ik'},peers:new Map()},'villa:960',198,()=>disponible);
  g.tick(1);g.votar();g.tick(.1);
  assert.ok(!g.fin&&g.fallo);
  disponible=true;g.reintentar();g.tick(.1);assert.ok(g.fin);
});

test('una pestaña suspendida no salta el trayecto colectivo',async()=>{
  const net={id:'a',hostId:'a',send(){}};
  const g=await grupo({net,peers:new Map([['b',{}]])},'villa:960',198);
  g.tick(300);
  assert.ok(g.pausa&&!g.fin);
});

test('no se salta por duplicado ni se hereda un voto al cambiar de anfitrión',async()=>{
  const cola=[];
  const clientes=await Promise.all(['a','b','c'].map(async id=>{
    const net={id,hostId:'a',send:(type,data)=>cola.push({from:id,type,data:structuredClone(data)})};
    const peers=new Map(['a','b','c'].filter(x=>x!==id).map(x=>[x,{}]));
    return {net,peers,g:await grupo({net,peers},'salitre:600',192)};
  }));
  function paso(){
    for(const c of clientes)c.g.tick(.5);
    for(const msg of cola.splice(0)) for(const c of clientes) if(c.net.id!==msg.from)c.g.recibir(msg);
  }
  for(let i=0;i<8;i++)paso();
  const [a,b,c]=clientes;
  assert.ok(a.g.partir());paso();paso();
  assert.ok(a.g.avance>0);
  a.g.votar(); b.g.votar(); b.g.votar(); paso(); paso();
  assert.equal(a.g.votos,2);
  assert.ok(!c.g.fin);
  b.net.hostId='b'; b.peers.delete('a'); paso();
  assert.ok(b.g.pausa && !b.g.fin);
  assert.equal(b.g.votos,0);
});

test('una compra, cambio sin recargo, llegada y regreso',async()=>{
  async function confirmar(s,ruta,motivo){
    const recibo=crypto.randomUUID(),grupo=[await compromiso(recibo)];
    const prueba={ruta,grupo,motivo,recibo};
    assert.ok(operar(s,'confirmar',prueba));
    assert.ok(!operar(s,'llegar'));
    assert.ok(operar(s,'confirmar',{...prueba,acta:[recibo]}));
  }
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
  assert.ok(!operar(v,'llegar'));
  await confirmar(v,'salitre:690','tiempo');
  assert.ok(operar(v,'llegar'));
  assert.ok(!operar(v,'llegar'));
  assert.equal(v.terminal,'villa');
  assert.ok(operar(v,'comprar'));
  assert.equal(v.pasaje.salida,960);
  assert.notEqual(v.pasaje.id,id);
  assert.ok(operar(v,'subir'));
  await confirmar(v,'villa:960','unanimidad');
  assert.ok(operar(v,'llegar'));
  assert.equal(v.terminal,'salitre');
  assert.equal(v.cash,4000);
  assert.ok(!operar(v,'comprar'));
  assert.equal(siguiente('villa',1041),1710);
});

test('el recibo pendiente sobrevive a nuevos intentos y solo admite el acta de su salida',async()=>{
  const s=fresh();assert.ok(operar(s,'comprar')&&operar(s,'subir'));
  const recibo=crypto.randomUUID(), otro=crypto.randomUUID();
  const prueba={ruta:'salitre:600',grupo:await Promise.all([recibo,otro].map(compromiso)),motivo:'unanimidad',recibo};
  assert.ok(operar(s,'confirmar',prueba));
  const v=restore(JSON.parse(JSON.stringify(s)));
  assert.ok(!operar(v,'reiniciar'));
  assert.ok(!operar(v,'confirmar',{...prueba,recibo:otro}));
  assert.ok(!operar(v,'llegar')&&!operar(v,'comprar'));assert.deepEqual(v.pasaje,s.pasaje);
  assert.ok(operar(v,'confirmar',{...prueba,acta:[recibo,otro]}));
  assert.ok(operar(v,'llegar'));assert.equal(v.cash,36000);
});

test('renuncia solo con recibo pendiente, devuelve una vez el precio pagado en ambos sentidos',async()=>{
  for(const terminal of ['salitre','villa']){
    const s=fresh();s.terminal=terminal;
    const tarifa=rutas[terminal].cop;
    assert.ok(operar(s,'comprar')&&operar(s,'perder')&&operar(s,'cambiar')&&operar(s,'subir'));
    const {id,salida}=s.pasaje;
    assert.ok(!operar(s,'renunciar',id));
    const recibo=crypto.randomUUID(),acta=[recibo,crypto.randomUUID()];
    const prueba={ruta:terminal+':'+salida,grupo:await Promise.all(acta.map(compromiso)),motivo:'unanimidad',recibo};
    assert.ok(operar(s,'confirmar',prueba));
    assert.ok(!operar(s,'renunciar',crypto.randomUUID()));
    const confirmado=restore(structuredClone(s));
    assert.ok(operar(confirmado,'confirmar',{...prueba,acta}));
    assert.ok(!operar(confirmado,'renunciar',id));
    const antiguo=structuredClone(s);delete antiguo.pasaje.pagado;
    antiguo.ledger=['pasaje:'+id];
    assert.throws(()=>restore({...s,pasaje:{...s.pasaje,pagado:tarifa+1}}));
    try{
      rutas[terminal].cop+=7000;
      for(const datos of [s,antiguo]){
        const v=restore(structuredClone(datos));
        assert.equal(v.pasaje.pagado,tarifa);
        assert.ok(operar(v,'renunciar',id));assert.ok(!operar(v,'renunciar',id));
        assert.equal(v.cash,85000);assert.equal(v.terminal,terminal);assert.equal(v.pasaje,null);
        assert.throws(()=>restore({...v,pasaje:s.pasaje}));
        const nuevo=restore(structuredClone(v));
        assert.ok(!operar(nuevo,'confirmar',{...prueba,acta}));
        assert.ok(operar(nuevo,'comprar')&&operar(nuevo,'subir'));
        assert.notEqual(nuevo.pasaje.id,id);assert.ok(!operar(nuevo,'renunciar',id));
        assert.ok(!operar(nuevo,'confirmar',{...prueba,acta}));
        assert.equal(nuevo.cash,85000-rutas[terminal].cop);
      }
    }finally{rutas[terminal].cop=tarifa;}
  }
});

test('no se puede inventar el recibo ausente ni reutilizar el de otra salida',async()=>{
  const acta=[crypto.randomUUID(),crypto.randomUUID()];
  const prueba={grupo:await Promise.all(acta.map(compromiso)),recibo:acta[0]};
  assert.ok(await verificar(prueba,acta));
  assert.ok(!await verificar(prueba,[acta[0],crypto.randomUUID()]));
  assert.ok(!await verificar(prueba,[acta[0],acta[0]]));
  assert.ok(!await verificar(prueba,acta.slice().reverse()));
});
