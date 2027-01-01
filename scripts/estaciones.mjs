// node scripts/estaciones.mjs mapa edificios vias lugares
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { aplicar, plataforma } from '../src/continente/vias.js';
import { vectores, suelo, relieve, edificiosExtra, ancho, alto } from '../src/continente/datos.js';
import { ubicar, medir } from '../src/combustible/ubicacion.js';
const rutas = process.argv.slice(2,6);
const informe=process.argv[6], antes=process.argv[7];
const previas=antes && JSON.parse(readFileSync(antes));
const originales=new Map(previas && [...previas.estaciones,...previas.isla].map(e=>[e[0],e]));
const medidas=[];
const indices = rutas.map(p=>JSON.parse(readFileSync(p+'/indice.json')).teselas);
const [mapa,extras,vias] = indices.slice(0,3).map(a=>new Map(a.map(t=>[t.id,t])));
function leer(i,t) {
  const b=readFileSync(rutas[i]+'/'+t.archivo);
  if (createHash('sha256').update(b).digest('hex') !== t.sha256) throw Error(t.archivo);
  return Uint8Array.from(b).buffer;
}
const estaciones=[], isla=[], descartes=[], origen={x:0,z:0};
// Interpolación de los dos triángulos de la retícula fina de terreno().
function malla(t,altura) {
  const vertice=(i,j)=>altura(t.X0+i*t.dx/8,t.Z0+j*t.dz/8,true);
  return (x,z)=>{
    const u=(x-t.X0)*8/t.dx,v=(z-t.Z0)*8/t.dz;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    return (1-Math.max(a,b))*vertice(i,j)+Math.min(a,b)*vertice(i+1,j+1)+
      Math.abs(a-b)*(a>b?vertice(i+1,j):vertice(i,j+1));
  };
}
function registrar(l,mundo,lista) {
  const fila=originales.get(l.id);
  const anterior=fila && medir({x:fila[4],z:fila[5],dx:fila[6],dz:fila[7],via:fila.slice(9)},mundo.ground);
  mundo.descarte=null;
  const p=ubicar(l,mundo);
  medidas.push({id:l.id,anterior,actual:p && medir(p,mundo.ground)});
  if (!p) return descartes.push([l.id,l.departamento,mundo.descarte || 'Sin bahía despejada en 150 m en la tesela']);
  lista.push([l.id,l.nombre,l.municipio,l.departamento,p.x,p.z,p.dx,p.dz,+p.grande,...p.via]);
}
for (const [id,t] of Object.entries(indices[3])) {
  if (!t) continue;
  const lista=JSON.parse(new TextDecoder().decode(leer(3,t))).filter(l=>l.tipo==='fuel');
  if (!lista.length) continue;
  if (Math.floor(medidas.length/250)!==Math.floor((medidas.length+lista.length)/250)) console.log(id,medidas.length);
  const m=mapa.get(id), b=leer(0,m), e=extras.get(id);
  const dem=relieve(await suelo(b,origen)), v=await vectores(b,origen);
  if (vias.has(id)) aplicar(leer(2,vias.get(id)),m.sha256,v.roads);
  const conductor={}, altura=plataforma(v.roads,dem.height,conductor);
  function ground(x,z,nivel,p) {
    conductor.x=x; conductor.z=z;
    conductor.yaw=p ? Math.atan2(-p.dx,-p.dz) : undefined;
    return altura ? altura(x,z,false,nivel) : dem.height(x,z);
  }
  // Igual que height en drive/control.js. En Pereira, incluso en la misma
  // vía, 13 cm pueden cambiar qué segmento gana en una curva.
  if (altura) ground.nivel=(x,z,y,nivel)=>y+(altura.via(x,z,nivel) ? .13 : .015);
  const piso=altura && malla(dem,(x,z)=>{conductor.yaw=undefined;return altura(x,z,true);});
  const adicionales=e && await edificiosExtra(leer(1,e),e.edificios,true);
  const onLand=(x,z)=>x>=dem.X0 && z>=dem.Z0 && x<dem.X0+ancho && z<dem.Z0+alto && dem.tierra(x,z);
  for (const l of lista) {
    if (l.estado==='restringido') { descartes.push([l.id,l.departamento,l.estado]); continue; }
    const buildings=v.buildings.slice();
    if (adicionales) for (let k=0;k<324;k++) {
      if (Math.abs((k%18+.5)*ancho/18+dem.X0-l.x)<650 &&
          Math.abs((Math.floor(k/18)+.5)*alto/18+dem.Z0-l.z)<650) buildings.push(...adicionales(k));
    }
    registrar(l,{...v,buildings,onLand,ground,piso},estaciones);
  }
}
// El lecho de la isla usa la máscara rasterizada por Chrome, no solo el DEM.
const base='data/san-andres/';
const costa=await build({bundle:true,write:false,globalName:'isla',stdin:{
  resolveDir:process.cwd(),contents:`
    import { coastline, makeBed } from './src/nature/coast.js';
    import { makeSpace } from './src/drive/space.js';
    import { unpackWorld } from './src/world.js';
    import { medir, ubicar } from './src/combustible/ubicacion.js';
    export function calcular([osm,casas,alturas,antes]) {
      const mundo=unpackWorld([osm,casas,Uint8Array.from(alturas).buffer],'data/san-andres/');
      const {ground}=makeSpace(mundo,[],[],makeBed(mundo,coastline(mundo)));
      return mundo.places.filter(l=>l.kind==='amenity=fuel').map(({id,name,x,z})=>{
        const p=ubicar({x,z},{...mundo,ground});
        const fila=antes?.find(f=>f[0]===id);
        const anterior=fila && medir({x:fila[4],z:fila[5],via:fila.slice(9)},ground);
        return {id,name,p,anterior,actual:p && medir(p,ground)};
      });
    }`,
}});
const navegador=await chromium.launch({channel:'chrome',args:['--use-mock-keychain']});
try {
  const pagina=await navegador.newPage();
  await pagina.addScriptTag({content:costa.outputFiles[0].text});
  const resultados=await pagina.evaluate(datos=>isla.calcular(datos),[
    readFileSync(base+'osm.json','utf8'),readFileSync(base+'gebouwen.json','utf8'),
    [...readFileSync(base+'hoogte.bin')],previas?.isla]);
  for (const {id,name,p,anterior,actual} of resultados) {
    medidas.push({id,anterior,actual});
    if (p) isla.push([id,name,'San Andrés','Isla',p.x,p.z,p.dx,p.dz,+p.grande,...p.via]);
    else descartes.push([id,'Isla','Sin bahía estable y despejada']);
  }
} finally { await navegador.close(); }
const datos={bron:'© OpenStreetMap contributors, Google Open Buildings v3, Quyca lugares v1',
  licentie:'ODbL 1.0',estaciones,isla,descartes};
console.log(estaciones.length,isla.length,descartes.length,new Set(estaciones.map(e=>e[3])).size);
writeFileSync('data/estaciones.json',JSON.stringify(datos)+'\n');
if (informe) writeFileSync(informe,JSON.stringify(medidas)+'\n');