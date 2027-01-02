// Uso: node scripts/medir-gente-nacional.mjs directorio-con-indice-y-teselas
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { vectores, suelo, relieve } from '../src/continente/datos.js';
import { idEn } from '../src/continente/mundo.js';
import { calle } from '../src/continente/vida/calle.js';
import { cuerpo } from '../src/drive/cuerpo.js';
import { controller } from '../src/drive/control.js';
const sitios=[["Bogotá", 4.5981, -74.076], ["Medellín", 6.2504, -75.568], ["Cali", 3.451, -76.533], ["Barranquilla", 10.98, -74.79], ["Cartagena", 10.423, -75.548], ["Bucaramanga", 7.118, -73.122], ["Pasto", 1.214, -77.278], ["Leticia", -4.215, -69.941], ["Salento", 4.637, -75.57], ["Villa de Leyva", 5.633, -73.525], ["La Línea", 4.455, -75.525], ["Llanos", 4.15, -72.35]];
const raiz=process.argv[2], origen={x:0,z:0};
const semilla=Number(process.argv[4]??715), modo=process.argv[5]??'local';
const largo=modo==='viaje', radio=largo?2600:480;
const {teselas}=JSON.parse(await readFile(join(raiz,'indice.json')));
for (const [nombre,lat,lon] of sitios) {
  const player={x:(lon+81.9)*110585.9,z:(13.5-lat)*111195.1,mode:'voertuig',vehicle:'auto',yaw:0,speed:0};
  const ids=new Set(), alturas=new Map(), datos={roads:[],buildings:[],trees:[]};
  for (const x of [-500,500]) for (const z of [-500,500]) ids.add(idEn(player.x+x,player.z+z));
  for (const id of ids) {
    const t=teselas.find(t=>t.id===id);
    const bytes=await readFile(join(raiz,t.archivo));
    if (createHash('sha256').update(bytes).digest('hex')!==t.sha256) throw Error(t.archivo);
    const b=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
    const v=await vectores(b,origen);
    datos.trees=datos.trees.concat(v.trees); datos.roads=datos.roads.concat(v.roads); datos.buildings=datos.buildings.concat(v.buildings);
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
  const dynamic=new Map(), ctx={trunks:datos.trees.filter(t=>d([t.x,t.z])<radio),world,dynamic,player,clock:{day:2,hours:12},bus:{on(){},emit(k,o){if(k==='notify') aviso=o.text;}},peers:new Map(),
    weather:{wet:0},input:{throttle:0,brake:0},test:true,t:(_,es)=>es};
  const drive=ctx.drive=controller(ctx);
  const metas=roads.filter(r=>!['steps','footway','pedestrian','path','cycleway'].includes(r.kind))
    .flatMap(r=>r.line).filter(q=>largo?d(q)>=2030 && d(q)<2250 && world.listo(...q):d(q)<190 && d(q)>75).map(([x,z])=>({x,z}));
  const salida=drive.space.nearest(player,false,(_,r)=>r.width>=3);
  if (salida) Object.assign(player,salida);
  let km=0,objetivo=0,viajes=0;
  const vida=calle(ctx,semilla); vida.iniciar();
  const antes=new Map(), N=Number(process.argv[3]??36000);
  let contactos=0,max=0,muros=0,solapes=0,calzada=0,apariciones=0,ms=0,quieto=0,parada=0;
  const recordar=a=>({x:a.x,z:a.z,quieto:0});
  for(const a of vida.peatones) antes.set(a,recordar(a));
  for(let i=0;i<N;i++) {
    const x=player.x,z=player.z;
    if (modo==='local' && !drive.auto.active && i%20===0 && metas.length) {
      const meta=metas[objetivo++%metas.length];
      if (d([meta.x,meta.z])>45 && drive.auto.start(meta)) viajes++;
    }
    if(modo!=='fijo') drive.update(.05);
    quieto=Math.hypot(x-player.x,z-player.z)<.0075?quieto+1:0;
    parada=Math.max(parada,quieto);
    km+=Math.hypot(x-player.x,z-player.z)/1000;
    const inicio=performance.now();
    vida.actualizar(.05);
    ms+=performance.now()-inicio;
    const lista=vida.peatones, carro=cuerpo(player);
    for(let j=0;j<lista.length;j++) {
      const a=lista[j];
      if(!antes.has(a)) {
        if(d([a.x,a.z])<80) apariciones++;
        antes.set(a,recordar(a));
      }
      const o=antes.get(a);
      if((o.x-a.x)**2+(o.z-a.z)**2>.25) Object.assign(o,recordar(a));
      max=Math.max(max,++o.quieto);
      if(drive.space.wall(a.x,a.z,.32)||drive.space.stem(a.x,a.z,.32)) muros++;
      const u=a.x-player.x,v=a.z-player.z;
      const t=Math.max(-carro.end,Math.min(carro.end,u*carro.dx+v*carro.dz));
      if(Math.abs(a.y-player.y)<2.8 && (u-t*carro.dx)**2+(v-t*carro.dz)**2<(a.r+carro.r)**2-1e-9) contactos++;
      const via=drive.space.at(a.x,a.z);
      if(via && !['footway','pedestrian','path','steps'].includes(via.kind) && a.accion!=='cruzar') calzada++;
      for(let k=0;k<j;k++) {
        const b=lista[k];
        if((a.x-b.x)**2+(a.z-b.z)**2<.64**2) solapes++;
      }
    }
    for(const a of antes.keys()) if(!dynamic.has(a.id)) {
      if(d([a.x,a.z])<80) apariciones++;
      antes.delete(a);
    }
  }
  console.log(JSON.stringify({nombre,semilla,gente:antes.size,max:max/20,contactos,muros,solapes,calzada,apariciones,ms:ms/N,km,parada:parada/20}));
  if(max>1200 || contactos || muros || solapes || calzada || apariciones) process.exitCode=1;
}