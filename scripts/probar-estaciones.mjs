// Las transferencias entre municipios son saltos; cada entrada y salida usa la colisión local.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import datos from '../data/estaciones.json' with {type:'json'};
import { fresh } from '../src/game/state.js';
const [mapa,edificios,vias,lugares]=process.argv.slice(2);
const grupos=Map.groupBy(datos.estaciones,e=>e[3]);
const filas=[];
for (let i=0;filas.length<300;i++) for (const a of grupos.values()) if (a[i]) filas.push(a[i]);
const s=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>console.error(e.message));
  await page.route(u=>u.pathname.startsWith('/fuente/'),async r=>{
    const [k,...partes]=new URL(r.request().url()).pathname.split('/fuente/')[1].split('/');
    const base={mapa,edificios,vias,lugares}[k];
    assert.ok(base && partes.every(p=>/^[\w.-]+$/.test(p) && p!=='..'));
    await r.fulfill({path:resolve(base,...partes)}).catch(()=>{});
  });
  await page.goto(s.url+'?test&inicio=1');
  const estado=fresh(); estado.cash=2000000; estado.tanques.golfkar=1;
  await page.evaluate(s=>localStorage.setItem('quyca.test.game',JSON.stringify(s)),estado);
  await page.goto(s.url+'?test&lugar=bogota&nivel=laag&mapa=/fuente/mapa/&edificios=/fuente/edificios/&vias=/fuente/vias/&lugares=/fuente/lugares/');
  await page.waitForFunction(()=>window.quyca?.frames>3,null,{timeout:90000});
  const territorios=new Set(); let n=0;
  const visitadas=new Set();
  for (const fila of filas) {
    const coordenadas=fila.slice(4,6).join();
    if (visitadas.has(coordenadas)) continue;
    visitadas.add(coordenadas);
    const resultado=await page.evaluate(async ([id,,,,x,z,dx,dz,,a,b])=>{
      const {ctx}=quyca,{player:p,world:w,tanqueo:t}=ctx;
      const pausa=ms=>new Promise(r=>setTimeout(r,ms));
      const leer=()=>JSON.parse(localStorage.getItem('quyca.test.game'));
      ctx.paused=true;
      Object.assign(p,{x:a,z:b,yaw:Math.atan2(-dx,-dz),speed:0,vehicle:'golfkar',mode:'voertuig'});
      const inicio=performance.now();
      while (!w.listo(a,b)||!w.listo(x,z)) {
        if (performance.now()-inicio>10000) return 'carga';
        await pausa(45);
      }
      ctx.paused=false;
      const tramo=()=>w.space.move(p,x-p.x,z-p.z);
      Object.assign(p,{x:a,z:b,speed:0});
      tramo();
      if (Math.hypot(p.x-x,p.z-z)>1 || t.cerca().id!==id) return 'entrada';
      const previo=leer();
      t.actualizar(1);
      document.querySelector('#tanque button:last-child').click();
      const panel=document.querySelector('#islero');
      if (!panel.open) return 'sin panel';
      panel.querySelector('[data-valor="5000"]').click();
      await pausa(30);
      for (let i=0;i<15 && panel.open && panel.querySelector('output').textContent.startsWith('$0 ');i++) await pausa(10);
      if (panel.open) panel.querySelector('button:enabled').click();
      const fin=leer();
      if (!(fin.cash<previo.cash && fin.tanques.golfkar>previo.tanques.golfkar)) return 'cobro';
      w.space.move(p,a-p.x,b-p.z);
      return Math.hypot(p.x-a,p.z-b)<1 ? 'ok' : 'salida';
    },fila);
    if (resultado==='ok') {n++; territorios.add(fila[3]);}
    console.log(n,territorios.size,fila[0],resultado);
    if (n>=200 && territorios.size===33) break;
  }
  assert.equal(territorios.size,33);assert.ok(n>=200);
} finally {await browser.close();s.close();}