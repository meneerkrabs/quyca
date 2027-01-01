import test from 'node:test';
import assert from 'node:assert/strict';
import { avance } from '../src/flight/ruta.js';
import { fresh, restore } from '../src/game/state.js';
import { acceso } from '../src/bogota/acceso.js';
import { abordar } from '../src/flight/visit.js';
import { ventana } from '../src/flight/ventana.js';

test('con movimiento reducido solo se pinta una imagen por fase', t => {
  let dibujos=0;
  const g=new Proxy({save(){dibujos++;},addColorStop(){}},{get:(obj,key)=>obj[key]??(()=>g)});
  globalThis.matchMedia=()=>({matches:true});
  t.after(()=>{delete globalThis.matchMedia;});
  const pintar=ventana({getContext:()=>g});
  pintar('despegue',0,0);
  pintar('despegue',.4,2.4);
  assert.equal(dibujos,1);
  pintar('nubes',0,6);
  assert.equal(dibujos,2);
});

test('el plazo libera la carga y un resultado tardío no sustituye al nuevo', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const vieja=Promise.withResolvers(), nueva=Promise.withResolvers();
  let cargas=0;
  const puerta=acceso({},()=>++cargas===1? vieja.promise : nueva.promise);
  const primera=puerta.preparar();
  t.mock.timers.tick(30000);
  await assert.rejects(primera,/plazo/);
  const segunda=puerta.preparar();
  vieja.resolve(()=>1);
  nueva.resolve(()=>2);
  assert.equal((await segunda)(),2);
  assert.equal((await puerta.preparar())(),2);
  assert.equal(cargas,2);
});

test('una cancelación sin cuota mantiene el asiento y da prioridad a reintentar la salida', async t => {
  const accion={focus(){}}, voz={}, carga=Promise.withResolvers();
  const g=new Proxy({addColorStop(){}},{get:(obj,key)=>obj[key]??(()=>g)});
  const panel={querySelectorAll:()=>[accion,{}],remove(){},
    querySelector:s=>s==='canvas'?{getContext:()=>g}:voz};
  globalThis.document={createElement:()=>panel};
  globalThis.matchMedia=()=>({matches:true});
  t.after(()=>{delete globalThis.document; delete globalThis.matchMedia;});
  const ctx={player:{mode:'voertuig',speed:6},hud:{append(){}},drive:{resetInput(){},
    auto:{active:true,park(){this.active=false;}}},input:{},t:(_,es)=>es};
  const plaza={disponible:()=>true,preparar:()=>carga.promise};
  let intentos=0, salidas=0;
  abordar(ctx,plaza,etapa=>{assert.equal(etapa,''); return ++intentos===2;},()=>salidas++,true);
  const vuelo=ctx.vuelo;
  assert.deepEqual([ctx.drive.auto.active,ctx.player.speed],[false,0]);
  vuelo.salir();
  assert.equal(ctx.vuelo,vuelo);
  assert.equal(ctx.player.busy,'vuelo');
  assert.equal(salidas,0);
  carga.reject(Error('tarde'));
  await Promise.resolve();
  vuelo.update(60);
  assert.match(voz.textContent,/cancelación/);
  assert.equal(accion.textContent,'Reintentar');
  accion.onclick();
  vuelo.salir();
  assert.deepEqual([ctx.vuelo,ctx.player.busy,intentos,salidas],[null,undefined,2,1]);
});

test('una carga fallida no bloquea la siguiente ni duplica la escena', async () => {
  let cargas=0;
  const puerta=acceso({},async()=>{
    if (++cargas===1) throw Error('sin conexión');
    return ()=>{};
  });
  await assert.rejects(puerta.preparar(),/sin conexión/);
  const [a,b]=await Promise.all([puerta.preparar(),puerta.preparar()]);
  assert.equal(a,b);
  assert.equal(cargas,2);
});

test('la aproximación empieza al cerrar la vuelta, nunca sin destino', () => {
  assert.equal(avance('abordaje',2,false),'despegue');
  assert.equal(avance('despegue',6,false),'nubes');
  assert.equal(avance('nubes',4,true),'aterrizaje');
  assert.equal(avance('nubes',4,false),'espera');
  assert.equal(avance('espera',2,true),'espera');
  assert.equal(avance('espera',6,false),'espera');
  assert.equal(avance('espera',6,true),'aterrizaje');
  assert.equal(avance('aterrizaje',6,true),'llegada');
});

test('el vuelo conserva el billete antiguo y no crea una quinta etapa', () => {
  const partida = {...fresh(),story:4};
  delete partida.vuelo;
  assert.equal(restore(partida).vuelo,'');
  for (const vuelo of ['asiento','bogota']) {
    assert.equal(restore({...partida,vuelo}).vuelo,vuelo);
    assert.throws(()=>restore({...fresh(),vuelo}));
  }
  assert.throws(()=>restore({...partida,vuelo:'otro'}));
});
