// Bahía real de la muestra de Bogotá, con un comercio y una señal de prueba.
import assert from 'node:assert/strict';
import datos from '../data/estaciones.json' with {type:'json'};
import { open } from './browser.mjs';
const fila=datos.estaciones.find(f=>f[0]==='w538091798');
const {page,errors,close}=await open({
  mobile:true,query:'test&lugar=bogota&nivel=laag&dia=2&hora=12&lugares=/prueba/',
  beforeNavigation:p=>p.route('**/prueba/indice.json',r=>r.fulfill({json:{teselas:[]}})),
});
try {
  await page.evaluate(([,,,,x,z,dx,dz])=>{
    const {player:p,lugares:v}=quyca.ctx;
    v.capa.ver=()=>{};
    Object.assign(p,{x,z,y:undefined,yaw:Math.atan2(-dx,-dz),speed:0,mode:'voertuig',vehicle:'golfkar'});
    v.estado.tanques.golfkar=1;
  },fila);
  await page.waitForFunction(([,,,,x,z])=>quyca.ctx.world.listo(x,z),fila);
  await page.evaluate(([id,,,,x,z])=>{
    const {world:w,lugares:v}=quyca.ctx;
    const locales=[];
    for(const b of w.blocks.values()) for(const casa of b.datos?.buildings??[]) {
      const [u,r]=casa.ring[0];
      if(Math.hypot(x-u,z-r)<135 && casa.ring.some(([a,c])=>Math.hypot(a-u,c-r)>5))
        locales.push({id,tipo:'amenity=fuel',formato:'gasolinera',estado:'registrado',area:45,x:u,z:r,
          puerta:[u,r,0,u,r],edificio:b.t.id+':'+casa.id});
    }
    if(!locales.length) throw Error('Falta la fachada de prueba');
    v.capa.datos.clear();
    v.capa.datos.set('local',{lista:[locales[0],{id:'bus',tipo:'highway=bus_stop',formato:'paradero',x:x+10,z}]});
  },fila);
  await page.waitForFunction(()=>quyca.ctx.lugares.visibles().length===2);
  const cerca=await page.evaluate(([id,,,,x,z,dx,dz])=>{
    const {scene,vida,lugares:v,tanqueo:t}=quyca.ctx;
    const l=v.visibles().find(a=>a.id===id);
    if(!l.frente || l.isla || !l.surtidorExterior || t.cerca().id!==id) throw Error('Surtidor duplicado o ausente');
    const grupo=scene.children.find(m=>m.userData.muebles===v.muebles);
    const bomba=scene.children.find(m=>m.children[0]?.isSprite && m.children[0].material.map?.image.width===512);
    const bajas=new Set();
    for(const o of [grupo.children[0].material.map,grupo.children[1].geometry,bomba.geometry,bomba.children[0].material.map])
      o.addEventListener('dispose',()=>bajas.add(o));
    window.limpio=()=>!grupo.parent && !bomba.parent && bajas.size===4 && !v.muebles;
    // Tras el salto, poblar como al llegar a otra ciudad. En marcha no nacen a menos de 81 m.
    vida.iniciar();
    let min=Infinity;
    for(let i=0;i<180;i++) {
      quyca.step(.1);
      for(const a of vida.peatones()) {
        const u=a.x-x,r=a.z-z;
        if(Math.max(Math.abs(u*dz-r*dx),Math.abs(u*dx+r*dz))<3.35) throw Error('Bahía ocupada');
        min=Math.min(min,Math.hypot(u,r));
      }
    }
    return {min,distancia:Math.min(...vida.peatones().map(a=>Math.hypot(a.x-x,a.z-z)))};
  },fila);
  console.log(cerca);
  assert.ok(cerca.distancia<80);
  if(process.env.FOTO_ESTACION) await page.screenshot({path:process.env.FOTO_ESTACION});
  await page.locator('#tanque button').last().click();
  await page.locator('#islero [data-valor="5000"]').click();
  await page.waitForFunction(()=>!quyca.ctx.tanqueo.abierto);
  const litros=await page.evaluate(()=>{
    const {player:p,lugares:v}=quyca.ctx;
    v.capa.datos.clear();
    p.x+=350;
    return v.estado.tanques.golfkar;
  });
  assert.ok(litros>1);
  await page.waitForFunction(()=>limpio());
  assert.deepEqual(errors,[]);
} finally {await close();}
