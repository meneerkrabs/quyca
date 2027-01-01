// Las transferencias entre municipios son saltos; cada entrada y salida usa la colisión local.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import datos from '../data/estaciones.json' with {type:'json'};
import { fresh } from '../src/game/state.js';
import { readFileSync } from 'node:fs';
import { idEn } from '../src/continente/mundo.js';
const [mapa,edificios,vias,lugares,informe]=process.argv.slice(2);
const medidas=JSON.parse(readFileSync(informe,'utf8'));
// El generador añade al final las bahías de la proyección local de San Andrés.
// Sus identificadores OSM también aparecen en la red nacional, con otra rasante.
const activas=medidas.filter(m=>m.actual);
const nacionales=activas.slice(0,datos.estaciones.length);
assert.deepEqual(activas.slice(nacionales.length).map(m=>m.id),datos.isla.map(f=>f[0]));
const alturas=new Map(nacionales.map(m=>[m.id,m.actual.desnivel]));
assert.equal(alturas.size,datos.estaciones.length);
const todas=datos.estaciones;
assert.ok(todas.every(f=>Number.isFinite(alturas.get(f[0]))));
const elegidas=new Map();
function agregar(f) {
  assert.ok(f);
  const k=f.slice(4,6).join();
  if (!elegidas.has(k)) elegidas.set(k,f);
}
for (const f of todas.toSorted((a,b)=>alturas.get(b[0])-alturas.get(a[0])).slice(0,50)) agregar(f);
assert.equal(elegidas.size,50);
for (const id of ['w50762080','w576822366','w655513658','n14346497683','w568354861','w214798102',
  'w1082340451','w571860068','w571860069','w1106854022','n10869038021','w1284900764','w508512802']) agregar(todas.find(f=>f[0]===id));
const zonas=Map.groupBy(todas,f=>f[3]);
for (const lista of zonas.values()) agregar(lista[0]);
for (const ciudad of ['Medellín','Cali','Manizales','Pereira','Pasto','Bucaramanga','Armenia','Tunja','Ibagué','Bogotá'])
  for (const fila of todas.filter(f=>f[2].startsWith(ciudad)).slice(0,17)) agregar(fila);
for (let i=1;elegidas.size<300 && i<todas.length;i++) {
  for (const lista of zonas.values()) if (lista[i] && elegidas.size<300) agregar(lista[i]);
}
const filas=[...elegidas.values()].sort((a,b)=>idEn(a[4],a[5]).localeCompare(idEn(b[4],b[5])));
assert.ok(filas.length>=300);
const s=await serve(0,'/quyca/');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errores=[];
  page.on('pageerror',e=>errores.push(e.message));
  await page.route(u=>u.pathname.startsWith('/fuente/'),async r=>{
    const [k,...partes]=new URL(r.request().url()).pathname.split('/fuente/')[1].split('/');
    const base={mapa,edificios,vias,lugares}[k];
    assert.ok(base && partes.every(p=>/^[\w.-]+$/.test(p) && p!=='..'));
    await r.fulfill({path:resolve(base,...partes)}).catch(()=>{});
  });
  const territorios=new Set(),fallos=[];
  for (const [i,fila] of filas.entries()) {
    // Partida nueva por tanda para no llenar el depósito ni arrastrar la caché gráfica.
    if (i%35===0) {
      await page.goto(s.url+'?test&inicio=1');
      const estado=fresh(); estado.cash=2000000; estado.tanques.golfkar=1;
      await page.evaluate(s=>localStorage.setItem('quyca.test.game',JSON.stringify(s)),estado);
      await page.goto(s.url+'?test&lugar=bogota&nivel=laag&mapa=/fuente/mapa/&edificios=/fuente/edificios/&vias=/fuente/vias/&lugares=/fuente/lugares/');
      await page.waitForFunction(()=>window.quyca?.frames>3,null,{timeout:90000});
    }
    const resultado=await page.evaluate(async ([fila,clave])=>{
      const [id,,,,x,z,dx,dz,,a,b]=fila;
      const {ctx}=quyca,{player:p,world:w,tanqueo:t}=ctx;
      const pausa=ms=>new Promise(r=>setTimeout(r,ms));
      const cuadro=()=>new Promise(requestAnimationFrame);
      const leer=()=>JSON.parse(localStorage.getItem('quyca.test.game'));
      ctx.paused=true;
      Object.assign(p,{x:a,z:b,y:undefined,yaw:Math.atan2(-dx,-dz),speed:0,vehicle:'golfkar',mode:'voertuig'});
      const inicio=performance.now();
      while (!w.listo(a,b)||!w.listo(x,z)) {
        if (performance.now()-inicio>30000) return 'carga';
        await pausa(45);
      }
      await cuadro();
      if (!w.tiles.get(clave)?.perfil) return 'sin rasante';
      const suelo=w.space.ground;
      const via=suelo(a,b);
      p.y=via+.13;
      ctx.paused=false;
      await cuadro();
      const cerca=(X,Z)=>Math.hypot(p.x-X,p.z-Z)<.25;
      function mover(X,Z) {
        const x0=p.x,z0=p.z,n=Math.ceil(Math.hypot(X-x0,Z-z0)/.2);
        for(let i=1;i<=n;i++) {
          const h=w.space.ground(p.x,p.z);
          const u=x0+(X-x0)*i/n-p.x,v=z0+(Z-z0)*i/n-p.z;
          if (w.space.move(p,u,v)) return 'choque';
          const y=w.space.ground(p.x,p.z), salto=Math.abs(y-h);
          if (!(salto<=.35 && salto<=.04*Math.hypot(u,v)+1e-6)) return 'pendiente '+salto;
          p.y=y+(w.space.at(p.x,p.z) ? .13 : .015);
          w.actualizar(p);
        }
        if(!cerca(X,Z)) return 'posición';
      }
      const entrada=mover(x,z);
      if (entrada) return 'entrada '+entrada;
      p.speed=0;
      const frames=quyca.frames;
      await pausa(2050);
      await cuadro();
      if (!cerca(x,z)||t.cerca().id!==id||quyca.frames<=frames+1) return 'parada';
      if (!(Math.abs(p.y-via)<=.35 && Math.abs(p.y-w.space.ground(p.x,p.z))<.16)) return 'altura';
      const c=ctx.camera.position;
      if (!(c.y>w.space.ground(c.x,c.z))) return 'cámara';
      const gl=ctx.renderer.getContext(),ancho=gl.drawingBufferWidth,alto=gl.drawingBufferHeight;
      const pixels=new Uint8Array(ancho*alto*4);
      gl.readPixels(0,0,ancho,alto,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let claros=0;
      for (let k=0;k<pixels.length;k+=4) if (Math.max(pixels[k],pixels[k+1],pixels[k+2])>24) claros++;
      if (claros<ancho*alto*.1) return 'negro';
      const boton=document.querySelector('#tanque button:last-child');
      const rect=boton.getBoundingClientRect();
      if (!boton.checkVisibility({opacityProperty:true,visibilityProperty:true}) || boton.disabled ||
          document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)!==boton) return 'botón';
      const previo=leer();
      boton.click();
      const panel=document.querySelector('#islero');
      if (!panel.open) return 'sin panel';
      panel.querySelector('[data-valor="5000"]').click();
      // El sello del cuadro puede ser anterior al clic. No cortar a cero pesos.
      const contador=panel.querySelector('output'), inicioCobro=performance.now();
      // El depósito guardado aún no descuenta el ralentí desde el último control.
      // Despachar al menos $100 para superar ese consumo incluso en cuadros rápidos.
      let pesos;
      do {
        await cuadro();
        if (performance.now()-inicioCobro>4000) return 'contador';
        pesos=Number(/^\$(\d+) /.exec(contador.textContent)?.[1]);
      } while (panel.open && pesos<100);
      if (panel.open) panel.querySelector('button:enabled').click();
      const fin=leer();
      if (!(pesos>=100 && pesos<=5000 && previo.cash-fin.cash===pesos &&
          fin.tanques.golfkar>previo.tanques.golfkar))
        return `cobro: ${pesos}, débito ${previo.cash-fin.cash}, litros ${fin.tanques.golfkar-previo.tanques.golfkar}`;
      const salida=mover(a,b);
      if (salida) return 'salida '+salida;
      await cuadro();
      return cerca(a,b) && Math.abs(p.y-via)<.2 && w.space.at(p.x,p.z) ? 'ok' : 'regreso';
    },[fila,idEn(fila[4],fila[5])]);
    console.log(i+1,fila[0],fila[2],resultado);
    if (resultado==='ok') territorios.add(fila[3]);
    else fallos.push([fila[0],resultado]);
  }
  console.log(filas.length,territorios.size,fallos.length);
  assert.deepEqual(errores,[]);
  assert.deepEqual(fallos,[]);
  assert.equal(territorios.size,33);
} finally {await browser.close();s.close();}