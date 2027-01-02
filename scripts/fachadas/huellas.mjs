import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { vectores, edificiosExtra } from '../../src/continente/datos.js';
import { capas } from '../../src/continente/capas.js';

export function centro(anillo) {
  return [0,1].map(i => {
    const a = anillo.map(p => p[i]);
    return (Math.min(...a) + Math.max(...a))/2;
  });
}
function leer(ruta, suma) {
  const b = readFileSync(ruta);
  if (createHash('sha256').update(b).digest('hex') !== suma) throw Error(ruta);
  return b;
}
if (import.meta.main) {
  const [base,extra,destino,...detalle] = process.argv.slice(2);
  mkdirSync(destino,{recursive:true});
  const sumas = ['0b585cd03763066b5f9d71607306dff0938d12ce62ccf0c5840e014ce0df24c9',capas[1].suma];
  for (const [i,raiz] of [base,extra].entries()) {
    const indice = JSON.parse(leer(raiz+'/indice.json',sumas[i]));
    let total = 0;
    for (const t of indice.teselas) {
      total += t.edificios;
      if (!t.edificios || (detalle.length && !detalle.includes(t.id))) continue;
      const ruta = `${destino}/${t.id}.${i}.${t.sha256}` + (detalle.length ? '.json' : '.xy');
      if (existsSync(ruta)) continue;
      const b = Uint8Array.from(leer(raiz+'/'+t.archivo,t.sha256)).buffer;
      const grupo = i && await edificiosExtra(b,t.edificios,true);
      const lista = i ? Array.from({length:324},(_,k)=>grupo(k)).flat() : (await vectores(b,{x:0,z:0})).buildings;
      if (lista.length !== t.edificios) throw Error(t.id);
      const datos = detalle.length ? JSON.stringify(lista.map(({id,levels,ring})=>({id,levels,ring}))) :
        Buffer.from(Float64Array.from(lista.flatMap(f=>centro(f.ring))).buffer);
      writeFileSync(ruta+'.tmp',datos);
      renameSync(ruta+'.tmp',ruta);
    }
    console.log(raiz,total);
  }
}
