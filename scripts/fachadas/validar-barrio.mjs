// Verificar las dos capas locales con los mismos anillos del trabajador.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { capas } from '../../src/continente/capas.js';
import { suelo, relieve, vectores, edificiosExtra } from '../../src/continente/datos.js';
import { dividir, casas } from '../../src/continente/malla.js';
import { compactar, abrirBloque } from '../../src/continente/compactar.js';
import { retiro } from '../../src/continente/retiro.js';
import { identificar } from '../../src/bogota/fachadas.js';
import { seleccionar } from '../../src/bogota/ficha.js';

const datos = JSON.parse(readFileSync('data/fachadas/-741_45.json'));
const fichas = new Map(datos.fichas.map(f=>[f.huella,f]));
const estimadas = new Set(datos.estimado);
function leer(ruta,suma) {
  const b = readFileSync(ruta);
  assert.equal(createHash('sha256').update(b).digest('hex'),suma,ruta);
  return b;
}
function tesela(raiz,suma) {
  const indice = JSON.parse(leer(`${raiz}/indice.json`,suma));
  const f = indice.teselas.find(t=>t.id===datos.tesela);
  return [f,Uint8Array.from(leer(`${raiz}/${f.archivo}`,f.sha256)).buffer];
}
const [base,extra] = process.argv.slice(2);
const [f,b] = tesela(base,'0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9');
const [e,adicional] = tesela(extra,capas[1].suma);
assert.equal(f.sha256,datos.suma);
const o = {x:0,z:0}, t = relieve(await suelo(b,o)), v = await vectores(b,o);
const grupoExtra = await edificiosExtra(adicional,e.edificios,true);
const {ids,rellenos} = identificar(t,v);
const conteo = [{leidas:0,manuales:0,estimadas:0},{leidas:0,manuales:0,estimadas:0}];
for (const [i,bloque] of dividir(t,v,rellenos).entries()) {
  const adicionales = grupoExtra(i);
  if (![...bloque.buildings,...adicionales].some(b=>fichas.has(b.id)||estimadas.has(b.id))) continue;
  compactar(bloque,t.X0,t.Z0);
  const g = abrirBloque(bloque);
  for (const [j,grupo] of [g,{...g,buildings:adicionales}].entries()) {
    retiro(grupo);
    const lista = [];
    for (const b of grupo.buildings) {
      const ficha = fichas.get(b.id);
      if (ids.has(b.id)) {
        if (ficha?.lote) conteo[j].manuales++;
      } else if (ficha?.lote) {
        assert.ok(seleccionar(b.ring,ficha),String(ficha.lectura));
        conteo[j].leidas++;
      } else if (estimadas.has(b.id)) {
        assert.ok(!ficha && b.levels<=2);
        b.fachada = 'C';
        lista.push(b);
      }
    }
    casas(t,{...grupo,buildings:lista},t.X0,t.Z0,true);
    conteo[j].estimadas += lista.filter(b=>b.fachada==='C').length;
  }
}
assert.deepEqual(conteo.map(c=>[c.leidas,c.manuales]),[[55,2],[23,0]]);
console.log({base:conteo[0],adicional:conteo[1]});
