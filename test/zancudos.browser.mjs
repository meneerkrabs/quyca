import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { fresh } from '../src/game/state.js';
import { inicio } from '../src/salud/reglas.js';

// Hospital de prueba en un edificio de la muestra local. Sin dependencia de Pages.
const servidor=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--use-mock-keychain','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  const sesion=await page.context().newCDPSession(page);
  await sesion.send('Emulation.setCPUThrottlingRate',{rate:3});
  const errores=[];
  page.on('pageerror',e=>errores.push(e.message));
  const clave='quyca.test.game';
  const guardado=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),clave);
  const clic=name=>page.getByRole('button',{name}).first().click();
  await page.goto(servidor.url+'?test&inicio=1');
  const estado={...fresh(),cash:0,day:4,salud:{...inicio(43),dia:2,fecha:1}};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[clave,estado]);
  await page.goto(servidor.url+'?test&lugar=bogota&lugares=/prueba/&hora=20');
  await page.waitForFunction(()=>window.quyca?.frames>3 && quyca.ctx.world.buildings.length,null,{timeout:90000});
  await page.evaluate(()=>{
    const {world,player:p,lugares:v}=quyca.ctx;
    let mejor=Infinity, local;
    for(const b of world.blocks.values()) for(const casa of b.datos?.buildings??[]) {
      const [x,z]=casa.ring[0], d=Math.hypot(p.x-x,p.z-z);
      if(d<mejor && world.listo(x,z) && casa.ring.some(([a,b])=>Math.hypot(a-x,b-z)>5)) {
        mejor=d;
        local={id:'prueba',tipo:'hospital',formato:'hospital',estado:'registrado',area:45,x,z,
          puerta:[x,z,0,x,z],edificio:b.t.id+':'+casa.id};
      }
    }
    v.capa.ver=()=>{};
    v.capa.datos.clear(); v.capa.datos.set('local',{lista:[local]});
    Object.assign(p,{mode:'voet',vehicle:'voet',x:local.x,z:local.z,speed:0});
  });
  await page.waitForFunction(()=>quyca.ctx.lugares.calle().some(l=>l.id==='prueba'));
  await page.getByText(/Koorts ·|Fiebre ·/).waitFor();
  await page.keyboard.press('f');
  await clic(/Klamboe|Toldillo/);
  assert.deepEqual(await guardado(),estado);
  await clic(/Gratis test|Prueba gratis/);
  await clic(/Gratis behandeling|Tratamiento gratis/);
  assert.equal((await guardado()).salud.dia,0);
  assert.equal((await guardado()).cash,0);
  await clic(/Naar buiten|Salir/);
  await page.evaluate(()=>Object.assign(quyca.ctx.lugares.estado.salud,{dia:1,fecha:1}));
  await page.getByText(/Koorts ·|Fiebre ·/).waitFor();
  await clic(/^Menu$|^Menú$/);
  await clic(/Opties · Muggen|Opciones · Zancudos/);
  await clic(/Muggen uitschakelen|Desactivar zancudos/);
  const uit=await guardado();
  assert.equal(uit.salud.activo,false);
  assert.equal(uit.salud.dia,0);
  await page.evaluate(k=>localStorage.setItem(k,'{}'),clave);
  await clic(/Muggen inschakelen|Activar zancudos/);
  assert.deepEqual(await guardado(),{});
  assert.equal(await page.evaluate(()=>{
    const {salud,hud}=quyca.ctx, n=hud.childElementCount;
    salud.quitar(); salud.quitar();
    return n-hud.childElementCount;
  }),8);
  assert.deepEqual(errores,[]);
  console.log('Consulta sin saldo, opciones, revisión y limpieza: correcto');
} finally { await browser.close(); servidor.close(); }
