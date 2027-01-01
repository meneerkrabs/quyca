import test from 'node:test';
import assert from 'node:assert/strict';
import { acceso, conPlazo } from '../src/bogota/acceso.js';
import { inicio, paso, libre, altura, cerca, centros, postes, formas, dentro } from '../src/parque/suelo.js';

test('el plazo descarta la respuesta tardía y permite otra elección',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const carga=Promise.withResolvers();
  const entradas=[];
  const viaje=conPlazo(carga.promise).then(abrir=>abrir());
  t.mock.timers.tick(29999);
  await Promise.resolve();
  assert.deepEqual(entradas,[]);
  t.mock.timers.tick(1);
  await assert.rejects(viaje,/plazo/);
  await conPlazo(Promise.resolve(()=>entradas.push('plaza'))).then(abrir=>abrir());
  carga.resolve(()=>entradas.push('cable'));
  await carga.promise;
  assert.deepEqual(entradas,['plaza']);
});

test('los pasos diagonales se deslizan por los bordes sin atravesar el obstáculo',()=>{
  for(const k of ['castillo','taj','lago']) {
    const [x,sur]=formas[k].reduce((a,b)=>a[1]>b[1]?a:b);
    const p={x:x-1,z:sur+.4};
    assert.ok(libre(p.x,p.z),k);
    let bloqueo=false;
    for(let i=0;i<15;i++) {
      const previo=p.z;
      paso(p,{steer:.5,throttle:1},.05);
      assert.ok(!dentro(p.x,p.z,formas[k]) && libre(p.x,p.z),k);
      if(p.z===previo) bloqueo=true;
    }
    assert.ok(bloqueo && p.x>x-1,k);
  }
});

test('la caminata cruza el relieve, alcanza Bogotá y respeta los obstáculos',()=>{
  const p=inicio();
  assert.ok(libre(p.x,p.z));
  const y=altura(p.x,p.z);
  assert.equal(cerca(p),null);
  for(let i=0;i<20;i++) paso(p,{throttle:1},.05);
  assert.equal(cerca(p),'Bogotá');
  assert.ok(altura(p.x,p.z)>y+.15);
  for(const [x,z] of [centros.castillo,centros.taj,centros.lago,...postes]) assert.ok(!libre(x,z));
  for(let i=0;i<400;i++) paso(p,{brake:1},.05);
  assert.ok(libre(p.x,p.z) && p.z<12);
  assert.ok(!libre(100,100));
});

test('solo la visita activa conserva el acceso local de la plaza',()=>{
  const parque={}, ctx={plaza:parque,player:{mode:'voet',busy:'parque'},drive:{},net:{id:'ik'},peers:new Map()};
  const puerta=acceso(ctx);
  assert.ok(puerta.disponible(null,parque));
  assert.ok(!puerta.disponible() && !puerta.disponible(null,{}));
  for(const [obj,k,v] of [[ctx,'lent',true],[ctx,'cable',{}],[ctx,'vuelo',{}],[ctx,'report',true],
    [ctx.player,'busy','plaza'],[ctx.player,'passenger',true],[ctx.drive,'source','taxi'],[ctx.net,'enSala',()=>true]]) {
    const previo=obj[k];obj[k]=v;
    assert.equal(puerta.disponible(null,parque),false,k);
    obj[k]=previo;
  }
});

test('no se atraviesan la fuente ni los cipreses del jardín',()=>{
  const [x,z]=centros.taj;
  assert.ok(!libre(x,z+30) && !libre(x+7,z+15));
  assert.ok(libre(x,z+22));
});
