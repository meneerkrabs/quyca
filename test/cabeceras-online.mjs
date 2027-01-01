// Prueba explícita con la versión publicada, sin sustituir fallos por otros municipios.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAPA, validar } from '../src/continente/red.js';
import { leerIndice } from '../src/teselas.js';
import { suelo, relieve, vectores } from '../src/continente/datos.js';
import { dividir } from '../src/continente/malla.js';
import { retiro } from '../src/continente/retiro.js';
import { mundo, N, W, H, clave } from '../src/continente/mundo.js';
import { posicionSegura } from '../src/continente/llegar.js';
import { cubierto } from '../src/inicio/buscar.js';
const indice = leerIndice(await (await fetch(MAPA+'indice.json')).json());
const filas = JSON.parse(readFileSync('data/cabeceras.json')).filas;
const bits = readFileSync('data/cobertura.bin');
const faltan = filas.filter(([, , ,lon,lat]) => {
  const f = indice.teselaEn(lon,lat);
  assert.equal(cubierto(bits,lon,lat),!!f);
  return !f;
});
console.log(filas.length,'sin cobertura:',faltan);
let semilla = Number(process.env.SEMILLA || 211);
for (let i=filas.length-1;i>0;i--) {
  semilla = (Math.imul(1664525,semilla)+1_013_904_223)>>>0;
  const j = Math.floor((i+1)*semilla/2**32);
  [filas[i],filas[j]]=[filas[j],filas[i]];
}
const errores=[];
let autos=0, peatones=0;
for (const [id,nombre,,lon,lat] of filas) {
  if (autos>=100 || errores.length>=5) break;
  try {
    const f = indice.teselaEn(lon,lat);
    const b = await validar(await (await fetch(MAPA+f.archivo)).arrayBuffer(),f);
    const o={x:0,z:0}, t=relieve(await suelo(b,o));
    const bloques=dividir(t,await vectores(b,o));
    const p={x:(lon+81.9)*110585.9,z:(13.5-lat)*111195.1,yaw:0,vehicle:'golfkar'};
    const w=mundo(p);
    w.tiles.set(f.id,{relieve:t});
    bloques.forEach((datos,k)=>{
      const x=t.X0+(k%N)*W, z=t.Z0+Math.floor(k/N)*H;
      if (Math.abs(x+W/2-p.x)>W/2+200 || Math.abs(z+H/2-p.z)>H/2+200) return;
      retiro(datos);
      const key=clave(x+1,z+1);
      w.blocks.set(key,{x,z,key,datos});
    });
    w.actualizar(p);
    const q=posicionSegura(w,p.vehicle,true);
    assert.ok(w.listo(q.x,q.z) && w.onLand(q.x,q.z) && w.space.dry({vehicle:p.vehicle,...q}) && w.space.at(q.x,q.z));
    const prueba={vehicle:p.vehicle,...q};
    assert.ok([1,-1].some(signo=>!w.space.move({...prueba},signo*Math.sin(q.yaw),signo*Math.cos(q.yaw))));
    if (prueba.vehicle==='voet') peatones++;
    else autos++;
    console.log(id,nombre,q.vehicle ?? p.vehicle,Math.round(Math.hypot(q.x-p.x,q.z-p.z)),'m');
  } catch(e) { errores.push([id,nombre,e.message]); }
}
console.log({autos,peatones});
assert.deepEqual(errores,[]);
assert.equal(autos,100);