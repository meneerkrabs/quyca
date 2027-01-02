// Dos documentos reales del mismo origen, con una puerta sintética en la muestra local de Bogotá.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { fresh } from '../src/game/state.js';
const s=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
const fallos=[];
const llave='quyca.test.game';
const continente=s.url+'?test&lugar=bogota&lugares=/prueba/&hora=22&dia=4';
const isla=s.url+'?test';
const ir=async(p,url)=>{await p.goto(url);await p.waitForFunction(()=>window.quyca?.frames>4,null,{timeout:60000});};
const leer=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),llave);
async function caso(nombre,prueba){
 const c=await browser.newContext({hasTouch:true});const p=await c.newPage();
 const errores=[];c.on('page',a=>a.on('pageerror',e=>errores.push(e.message)));p.on('pageerror',e=>errores.push(e.message));
 try{
  await p.goto(s.url+'?test&inicio=1');await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[llave,fresh()]);
  await prueba(p,c);assert.deepEqual(errores,[]);console.log('OK',nombre);
 }catch(e){fallos.push(nombre);console.error(nombre,e.stack?.slice(0,480));}finally{await c.close();}
}
const accion=p=>p.locator('.co-bar button').filter({hasText:/\$/}).first();
async function entrar(p,formato){
 await p.waitForFunction(()=>[...quyca.ctx.world.blocks.values()].some(b=>b.datos?.buildings.length));
 await p.evaluate(formato=>{
 const {world:w,player:p,lugares:v}=quyca.ctx;let mejor=Infinity,local;
 for(const b of w.blocks.values())for(const casa of b.datos?.buildings??[]){
   const [x,z]=casa.ring[0];const d=Math.hypot(p.x-x,p.z-z);
   if(d<mejor&&w.listo(x,z)&&casa.ring.some(([a,b])=>Math.hypot(a-x,b-z)>5)){
    mejor=d;local={id:'prueba',tipo:'shop:convenience',formato,estado:'registrado',area:45,x,z,puerta:[x,z,0,x,z],edificio:b.t.id+':'+casa.id};
   }
 }
 v.capa.ver=()=>{};v.capa.datos.clear();v.capa.datos.set('local',{lista:[local]});
 Object.assign(p,{mode:'voet',vehicle:'voet',x:local.x,z:local.z,speed:0});
 },formato);
 await p.waitForFunction(()=>quyca.ctx.lugares.visibles().some(l=>l.id==='prueba'),null,{timeout:5000});
 await p.keyboard.press('f');await p.waitForFunction(()=>quyca.ctx.lugares.dentro,null,{timeout:3000});
}
try{
 await caso('checkpoint pasivo de isla oculta no invalida compra',async(p,c)=>{
  await ir(p,isla);
  await p.evaluate(()=>{
   quyca.ctx.renderer.setAnimationLoop(null);
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
  });
  const otra=await c.newPage();await ir(otra,continente);await entrar(otra,'tienda');
  const antes=await leer(otra);
  await p.evaluate(()=>quyca.modules.game.update(11));
  assert.deepEqual(await leer(otra),antes,'La isla oculta no debe escribir un checkpoint pasivo');
  assert.equal(await otra.locator('[data-partida-antigua]').count(),0);
  await accion(otra).click();
  assert.equal((await leer(otra)).cash,antes.cash-1500);
 });
 await caso('checkpoint obsoleto de isla',async(p,c)=>{
  await ir(p,isla);const otra=await c.newPage();await ir(otra,continente);await entrar(otra,'tienda');await accion(otra).click();
  const nuevo=await leer(otra);assert.ok(nuevo.cash<85000);
  const aviso=await p.locator('[data-partida-antigua]').count();
  await p.evaluate(()=>quyca.modules.game.update(11));assert.equal((await leer(p)).cash,nuevo.cash);assert.equal(aviso,1);
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));assert.deepEqual(await leer(p),nuevo);
  assert.equal(await p.locator('[data-partida-antigua]').count(),1);
 });
 await caso('compra obsoleta de continente',async(p,c)=>{
  await ir(p,continente);await entrar(p,'tienda');const otra=await c.newPage();await ir(otra,isla);
  // Usar la transacción de la isla, no forzar un checkpoint con un salto de
  // simulación. La prueba anterior ya cubre el checkpoint de una pestaña antigua.
  const guardo = await otra.evaluate(() => quyca.ctx.inventory.change(s => {
   s.cash = 63000;
   return true;
  }, 'Prueba de compra obsoleta'));
  assert.equal(guardo, true, 'La isla confirma el guardado de 63.000');
  const guardado = await leer(otra);
  assert.equal(guardado.cash,63000);
  assert.deepEqual(await leer(p),guardado);
  await accion(p).click();
  assert.deepEqual(await leer(p),guardado,'La compra antigua no cambia saldo, recibos ni inventario');
  assert.equal(await p.locator('[data-partida-antigua]').count(),1);
 });
 await caso('viaje y regreso en una pestaña sin revisión previa',async p=>{
  await ir(p,isla);await p.evaluate(()=>quyca.modules.game.state.cash=67000);
  await ir(p,continente);assert.equal((await leer(p)).cash,67000);
  await entrar(p,'tienda');await accion(p).click();assert.equal((await leer(p)).cash,65500);
  await p.goBack();await p.waitForFunction(()=>window.quyca?.modules?.game);
  if(await p.locator('[data-partida-antigua]').count()){
   await Promise.all([p.waitForEvent('load'),p.locator('[data-partida-antigua] button').click()]);
   await p.waitForFunction(()=>window.quyca?.modules?.game);
  }
  assert.equal(await p.evaluate(()=>quyca.modules.game.state.cash),65500);
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  assert.equal((await leer(p)).cash,65500);
 });
 await caso('restauración de caché antes de storage',async p=>{
  await ir(p,isla);
  await p.evaluate(k=>{
    dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    const copia=JSON.parse(localStorage.getItem(k));copia.cash=12345;localStorage.setItem(k,JSON.stringify(copia));
    dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    quyca.modules.game.update(11);
  },llave);
  assert.equal((await leer(p)).cash,12345);assert.equal(await p.locator('[data-partida-antigua]').count(),1);
 });
 await caso('fallo al guardar y reintento sin cobro doble',async p=>{
  await ir(p,continente);await entrar(p,'tienda');const antes=await leer(p);
  await p.evaluate(()=>{window.escribir=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('cuota');};});
  await accion(p).click();assert.deepEqual(await leer(p),antes);
  assert.equal(await p.evaluate(()=>quyca.ctx.lugares.estado.cash),antes.cash);
  await p.evaluate(()=>Storage.prototype.setItem=window.escribir);await accion(p).click();assert.equal((await leer(p)).cash,83500);
 });
 await caso('escritura ignorada sin modificar el saldo',async p=>{
  await ir(p,continente);await entrar(p,'tienda');const antes=await leer(p);
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{};});
  await accion(p).click();assert.deepEqual(await leer(p),antes);
  assert.equal(await p.evaluate(()=>quyca.ctx.lugares.estado.cash),antes.cash);
 });
 await caso('mañana continua al cambiar de minuto, recargar y viajar',async p=>{
  await p.addInitScript(()=>{Date.now=()=>Date.UTC(2026,0,2,3)+Number(sessionStorage.avance||0);});
  await ir(p,continente);await entrar(p,'hotel');await accion(p).click();
  const hora=()=>p.evaluate(()=>[quyca.ctx.clock.day,quyca.ctx.clock.hours]);
  assert.equal((await leer(p)).cash,61000);
  assert.deepEqual(await hora(),[5,7]);
  await p.evaluate(()=>{sessionStorage.avance=60000;quyca.step(0);});
  assert.deepEqual(await hora(),[5,7+1/60]);
  await p.reload();await p.waitForFunction(()=>window.quyca?.frames>4);
  assert.deepEqual(await hora(),[5,7+1/60]);
  await ir(p,continente.replace('bogota','salento').split('&hora')[0]);
  assert.deepEqual(await hora(),[5,7+1/60]);
  await p.evaluate(()=>{sessionStorage.avance=41*3600000;quyca.step(0);});
  assert.deepEqual(await hora(),[0,0]);
 });
 await caso('la compra respeta la hora de prueba y dormir no cobra si falla',async p=>{
  await ir(p,continente);await entrar(p,'tienda');await accion(p).click();
  assert.deepEqual(await p.evaluate(()=>[quyca.ctx.clock.day,quyca.ctx.clock.hours]),[4,22]);
  await ir(p,continente);await entrar(p,'hotel');const antes=await leer(p);
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('cuota');};});
  await accion(p).click();assert.deepEqual(await leer(p),antes);
  assert.deepEqual(await p.evaluate(()=>[quyca.ctx.clock.day,quyca.ctx.clock.hours]),[4,22]);
 });
 await caso('foco, tabulación, caminar, comprar y salir con teclado',async p=>{
  await ir(p,continente);await entrar(p,'tienda');
  assert.ok(await accion(p).evaluate(b=>b===document.activeElement && getComputedStyle(b).outlineStyle!=='none'));
  for(const tecla of ['w','ArrowLeft']){
   const pose=()=>p.evaluate(()=>quyca.ctx.lugares.pose);
   const antes=await pose();await p.keyboard.down(tecla);
   await p.waitForFunction(a=>JSON.stringify(quyca.ctx.lugares.pose)!==JSON.stringify(a),antes,{timeout:2500});
   await p.keyboard.up(tecla);
  }
  await p.keyboard.press('Enter');assert.equal((await leer(p)).cash,83500);
  await p.keyboard.press('Tab');await p.keyboard.press('Space');
  assert.equal(await p.evaluate(()=>quyca.ctx.lugares.dentro),false);
 });
 await caso('comer con mando y volver con B',async p=>{
  await ir(p,continente);await entrar(p,'café');
  await p.evaluate(()=>{navigator.getGamepads=()=>[{axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:i===window.pulsado}))}];});
  const pulsar=async i=>p.evaluate(async i=>{
    const paso=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    await paso();window.pulsado=i;await paso();window.pulsado=null;await paso();
  },i);
  await pulsar(13);await pulsar(12);await pulsar(0);assert.ok((await leer(p)).cash<85000);
  await pulsar(1);assert.equal(await p.evaluate(()=>quyca.ctx.lugares.dentro),false);
 });
 await caso('doble clic, menú táctil y salida hacia la isla',async p=>{
  await ir(p,continente);await entrar(p,'tienda');await accion(p).dblclick();
  assert.equal((await leer(p)).cash,83500);
  await p.getByRole('button',{name:/^Men[uú]$/}).tap({timeout:2500});
  const dialogo=p.locator('dialog.inicio');
  await dialogo.getByRole('button',{name:/verhaal|historia/i}).tap();
  await dialogo.getByRole('button',{name:/^(Vertrekken|Salir)$/}).tap();
  await p.waitForFunction(()=>window.quyca?.modules?.game);
  assert.equal(await p.evaluate(()=>quyca.modules.game.state.cash),83500);
 });
 await caso('sin saldo no se adelanta el reloj ni se cobra al tocar',async p=>{
  await p.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v.cash=10;localStorage.setItem(k,JSON.stringify(v));},llave);
  await ir(p,continente);await entrar(p,'hotel');const antes=await leer(p);
  await accion(p).tap();assert.deepEqual(await leer(p),antes);
  assert.equal(await p.evaluate(()=>quyca.ctx.clock.hours),22);
  await p.getByRole('button',{name:/^(Naar buiten|Salir)$/}).tap();
  assert.equal(await p.evaluate(()=>quyca.ctx.lugares.dentro),false);
 });
 assert.deepEqual(fallos,[]);
}finally{await browser.close();s.close();}
