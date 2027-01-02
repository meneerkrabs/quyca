// Uso: node scripts/medir-vida-nacional.mjs directorio-con-indice-y-teselas
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { vectores, suelo, relieve } from '../src/continente/datos.js';
import { idEn } from '../src/continente/mundo.js';
import { redLocal } from '../src/continente/vida/red.js';
import { tramo } from '../src/continente/vida/carriles.js';
import { calle } from '../src/continente/vida/calle.js';
import { controller } from '../src/drive/control.js';
import { touches } from '../src/drive/cuerpo.js';
const sitios=[["Bogotá", 4.5981, -74.076], ["Medellín", 6.2504, -75.568], ["Cali", 3.451, -76.533], ["Barranquilla", 10.98, -74.79], ["Cartagena", 10.423, -75.548], ["Bucaramanga", 7.118, -73.122], ["Pasto", 1.214, -77.278], ["Leticia", -4.215, -69.941], ["Salento", 4.637, -75.57], ["Villa de Leyva", 5.633, -73.525], ["La Línea", 4.455, -75.525], ["Llanos", 4.15, -72.35]];
const raiz=process.argv[2], origen={x:0,z:0};
const semilla=Number(process.argv[4]??715), modo=process.argv[5]??'local';
const largo=modo==='viaje', radio=largo?2600:480;
const {teselas}=JSON.parse(await readFile(join(raiz,'indice.json')));
for (const [nombre,lat,lon] of sitios) {
  if(process.argv[6] && !process.argv.slice(6).includes(nombre)) continue;
  const player={x:(lon+81.9)*110585.9,z:(13.5-lat)*111195.1,mode:'voertuig',vehicle:'auto',yaw:0,speed:0};
  const ids=new Set(), alturas=new Map(), datos={roads:[],buildings:[]};
  for (const x of [-500,500]) for (const z of [-500,500]) ids.add(idEn(player.x+x,player.z+z));
  for (const id of ids) {
    const t=teselas.find(t=>t.id===id);
    const bytes=await readFile(join(raiz,t.archivo));
    if (createHash('sha256').update(bytes).digest('hex')!==t.sha256) throw Error(t.archivo);
    const b=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
    const v=await vectores(b,origen);
    datos.roads=datos.roads.concat(v.roads); datos.buildings=datos.buildings.concat(v.buildings);
    alturas.set(id,relieve(await suelo(b,origen)));
  }
  const height=(x,z)=>alturas.get(idEn(x,z))?.height(x,z)??NaN;
  const d=([x,z])=>Math.hypot(x-player.x,z-player.z);
  if (nombre==='Llanos' || nombre==='La Línea') {
    const puntos=datos.roads.filter(r=>nombre==='Llanos'?r.kind==='track':['primary','trunk'].includes(r.kind)).flatMap(r=>r.line);
    if (!puntos.length) {console.log(nombre,'sin vía', [...new Set(datos.roads.map(r=>r.kind))]);continue;}
    [player.x,player.z]=puntos.sort((a,b)=>d(a)-d(b))[0];
  }
  player.y=height(player.x,player.z);
  const roads=datos.roads.filter(r=>r.line.some(q=>d(q)<radio)), buildings=datos.buildings.filter(f=>d(f.ring[0])<radio);
  const centro={...player};
  const world={spawn:player,roads,buildings,areas:[],height,onLand:()=>true,listo:(x,z)=>Math.hypot(x-centro.x,z-centro.z)<radio-10 && Number.isFinite(height(x,z)),blocks:new Map([[1,{datos:{roads}}]])};
  let aviso='';
  const dynamic=new Map(), ctx={world,dynamic,player,clock:{day:2,hours:12},bus:{on(){},emit(k,o){if(k==='notify') aviso=o.text;}},peers:new Map(),
    weather:{wet:0},input:{throttle:0,brake:0},test:true,t:(_,es)=>es};
  const drive=ctx.drive=controller(ctx);
  if(modo==='cobertura') {
    // Arcos dirigidos completos, con al menos una salida sin invertir el sentido.
    const red=redLocal(), auto={r:.88,end:1.13,radio:3,cruise:13};
    while(!red.actualizar(world.blocks,1024)) { /* incluir el bloque completo */ }
    let validos=0;
    for(const e of red.vias) if(e.b.out.some(o=>o.b!==e.a &&
      tramo(ctx,auto,e,o,0,e.length-Math.min(6,e.length*.47,o.length*.47)))) validos++;
    console.log(JSON.stringify({nombre,validos,arcos:red.vias.size}));
    continue;
  }
  const metas=roads.filter(r=>!['steps','footway','pedestrian','path','cycleway'].includes(r.kind))
    .flatMap(r=>r.line).filter(q=>largo?d(q)>=2030 && d(q)<2250 && world.listo(...q):d(q)<190 && d(q)>75).map(([x,z])=>({x,z}));
  const salida=drive.space.nearest(player,false,(_,r)=>r.width>=3);
  if (salida) Object.assign(player,salida);
  let km=0,objetivo=0,viajes=0;
  if(modo==='sin') ctx.sinJugador=true;
  const vida=calle(ctx,semilla); vida.iniciar();
  let bloqueo, quieto=0, detenido=0, destino;
  if(largo) {
    // Muestrear distintas vías, no solo los primeros vértices de una curva.
    for(let j=0;j<Math.min(metas.length,24);j++) {
      const meta=metas[Math.floor(j*metas.length/Math.min(24,metas.length))];
      if(drive.auto.start(meta)) { destino=meta; viajes++; break; }
    }
    if(!metas.length) aviso='Sin destinos a 2 km en los bloques cargados';
  }
  const hist=new Uint32Array(2001), antes=new Map();
  let n=0,max=0,fuera=0,roces=0,apariciones=0,pasos=0;
  for (const a of dynamic.values()) antes.set(a,{x:a.x,z:a.z,quieto:0});
  const inicio=performance.now(), N=Number(process.argv[3]??36000);
  for(let i=0;i<N;i++) {
    const x=player.x,z=player.z;
    if (largo && !drive.auto.active) break;
    if (modo==='local' && !drive.auto.active && i%20===0 && metas.length) {
      const meta=metas[objetivo++%metas.length];
      if (d([meta.x,meta.z])>45 && drive.auto.start(meta)) viajes++;
    }
    if(modo!=='fijo' && modo!=='sin') drive.update(.05);
    quieto=Math.hypot(x-player.x,z-player.z)<.0075?quieto+1:0;
    detenido=Math.max(detenido,quieto);
    km+=Math.hypot(x-player.x,z-player.z)/1000;
    vida.actualizar(.05);
    for(const a of dynamic.values()) {
      if (!antes.has(a)) {
        if (d([a.x,a.z])<80) apariciones++;
        antes.set(a,{x:a.x,z:a.z,quieto:0});
      }
      const o=antes.get(a);
      if (!a.edge) continue;
      const v=Math.hypot(a.x-o.x,a.z-o.z)*20;
      o.x=a.x;o.z=a.z;o.quieto=v<.15?o.quieto+1:0;
      if(o.quieto>max) {
        max=o.quieto;
        bloqueo=[a.id,a.causa,Math.round(d([a.x,a.z])),a.edge.road.kind];
      } hist[Math.min(2000,Math.round(v*100))]++;n++;
      const e=a.edge;
      if(Math.abs((a.x-e.a.x)*e.dz-(a.z-e.a.z)*e.dx)>e.road.width/2+.001) fuera++;
      for(const c of vida.cars) {
        if(c.id>a.id && touches(c,a)) roces++;
        if(a.type>=6 || c.edge!==e || c.s<=a.s || c.s-a.s>=1) continue;
        if(Math.abs((c.x-a.x)*e.dz-(c.z-a.z)*e.dx)>=c.r+a.r) (o.pares??=new Set()).add(c);
      }
      if(o.pares) for(const c of o.pares) {
        if(c.edge!==e || !vida.cars.includes(c)) o.pares.delete(c);
        else if(a.s-c.s>a.r+a.end+c.r+c.end) { pasos++; o.pares.delete(c); }
      }
    }
    for(const a of antes.keys()) if(!dynamic.has(a.edge?'life:v'+a.id:a.id)) {
      if(d([a.x,a.z])<80) apariciones++;
      antes.delete(a);
    }
  }
  let k=0; const mediana=hist.findIndex(x=>(k+=x)>=n/2)/100;
  console.log(JSON.stringify({nombre,semilla,modo,km,viajes,aviso,pendiente:destino&&d([destino.x,destino.z]),detenido:detenido/20,bloqueo,x:centro.x,z:centro.z,...vida.datos(),mediana,max:max/20,roces,fuera,apariciones,pasos,n,ms:(performance.now()-inicio)/N}));
}
