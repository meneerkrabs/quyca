// node scripts/estaciones.mjs mapa edificios vias lugares
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unpackWorld } from '../src/world.js';
import { aplicar } from '../src/continente/vias.js';
import { vectores, suelo, relieve, edificiosExtra, ancho, alto } from '../src/continente/datos.js';
import { ubicar } from '../src/combustible/ubicacion.js';
const rutas = process.argv.slice(2);
const indices = rutas.map(p=>JSON.parse(readFileSync(p+'/indice.json')).teselas);
const [mapa,extras,vias] = indices.slice(0,3).map(a=>new Map(a.map(t=>[t.id,t])));
function leer(i,t) {
  const b=readFileSync(rutas[i]+'/'+t.archivo);
  if (createHash('sha256').update(b).digest('hex') !== t.sha256) throw Error(t.archivo);
  return Uint8Array.from(b).buffer;
}
const estaciones=[], isla=[], descartes=[], origen={x:0,z:0};
function registrar(l,mundo,lista) {
  const p=ubicar(l,mundo);
  if (!p) return descartes.push([l.id,l.departamento,'Sin bahía despejada en 150 m en la tesela']);
  const n=a=>Number(a.toFixed(3));
  lista.push([l.id,l.nombre,l.municipio,l.departamento,n(p.x),n(p.z),n(p.dx),n(p.dz),+p.grande,...p.via.map(n)]);
}
for (const [id,t] of Object.entries(indices[3])) {
  if (!t) continue;
  const lista=JSON.parse(new TextDecoder().decode(leer(3,t))).filter(l=>l.tipo==='fuel');
  if (!lista.length) continue;
  const m=mapa.get(id), b=leer(0,m), e=extras.get(id);
  const dem=relieve(await suelo(b,origen)), v=await vectores(b,origen);
  if (vias.has(id)) aplicar(leer(2,vias.get(id)),m.sha256,v.roads);
  const adicionales=e && await edificiosExtra(leer(1,e),e.edificios,true);
  const onLand=(x,z)=>x>=dem.X0 && z>=dem.Z0 && x<dem.X0+ancho && z<dem.Z0+alto && dem.tierra(x,z);
  for (const l of lista) {
    if (l.estado==='restringido') { descartes.push([l.id,l.departamento,l.estado]); continue; }
    const buildings=v.buildings.slice();
    if (adicionales) for (let k=0;k<324;k++) {
      if (Math.abs((k%18+.5)*ancho/18+dem.X0-l.x)<650 &&
          Math.abs((Math.floor(k/18)+.5)*alto/18+dem.Z0-l.z)<650) buildings.push(...adicionales(k));
    }
    registrar(l,{...v,buildings,onLand},estaciones);
  }
}
const base='data/san-andres/';
const mundo=unpackWorld(['osm.json','gebouwen.json','hoogte.bin'].map((f,i)=>i===2 ?
  Uint8Array.from(readFileSync(base+f)).buffer : readFileSync(base+f,'utf8')),base);
for (const l of mundo.places.filter(l=>l.kind==='amenity=fuel'))
  registrar({...l,nombre:l.name,municipio:'San Andrés',departamento:'Isla'},mundo,isla);
const datos={bron:'© OpenStreetMap contributors, Google Open Buildings v3, Quyca lugares v1',
  licentie:'ODbL 1.0',estaciones,isla,descartes};
console.log(estaciones.length,isla.length,descartes.length,new Set(estaciones.map(e=>e[3])).size);
writeFileSync('data/estaciones.json',JSON.stringify(datos)+'\n');
