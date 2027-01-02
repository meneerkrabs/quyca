// Capa experimental: no publicar. No se usan las respuestas de control.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { valida } from '../../src/bogota/ficha.js';
const [raiz, tesela='-732_71', origen=`${raiz}/lecturas.json`]=process.argv.slice(2);
if (!/^-\d{3}_-?\d{1,3}$/.test(tesela)) throw Error('Tesela no válida');
const archivo=readdirSync(`${raiz}/huellas`).find(p=>p.startsWith(tesela+'.0.') && p.endsWith('.json'));
const edificios=JSON.parse(readFileSync(`${raiz}/huellas/${archivo}`));
const colores={blanco:0xefece2,gris:0x989797,amarillo:0xf9cd73,azul:0x548abe,verde:0x89ac74,
  rojo:0xb65543,naranja:0xcb764e,marron:0x905742,rosa:0xe8a299};
const fichas=[];
for (const {enlace:e,lector,version,campos:c} of Object.values(JSON.parse(readFileSync(origen)))) {
  if ((e.tesela ?? '-732_71')!==tesela || !(e.confianza>=.6) || e.huella>=1000000) continue;
  const ring=edificios[e.huella].ring;
  const extremos=[ring[e.arista],ring[(e.arista+1)%ring.length]];
  const filas=c.vanos.split('/');
  // Si el modelo se contradice, el conteo de pisos manda. No inventar ventanas observadas.
  const vanos=Array.from({length:c.pisos},(_,i)=>filas[i]||'-').join('/');
  const f={...e,extremos,lector,versionLector:version??'1',version:1,nivel:'B',experimental:true,
    altura:c.pisos*3.3+.4,pisos:c.pisos,pared:colores[c.color],madera:0x634d45,zocalo:0x716868,
    vanos,remate:c.techo,balcon:c.balcon,material:'desconocido',local:false,
    origen:{altura:'estimado',pisos:'visto',pared:'visto',madera:'estimado',zocalo:'estimado',
      vanos:vanos===c.vanos?'visto':'estimado',remate:'visto',balcon:'visto',material:'estimado',local:'estimado'}};
  if (!valida(f)) throw Error('Ficha inválida');
  fichas.push(f);
}
const capa={tesela,suma:archivo.split('.')[2],bron:'Mapillary',licentie:'CC BY-SA 4.0',fichas};
writeFileSync(`${raiz}/${tesela}.json`,JSON.stringify(capa));
console.log(fichas.length);
// Histograma local; no inferir un estilo regional de una muestra de otro barrio.
const rasgos={};
for (const clave of ['pisos','pared','vanos','remate','balcon']) {
  const histograma={};
  for (const f of fichas) {
    if (f.origen[clave]!=='visto') continue;
    histograma[f[clave]]=(histograma[f[clave]]??0)+1;
  }
  rasgos[clave]=histograma;
}
writeFileSync(`${raiz}/${tesela}.estilo.json`,JSON.stringify({
  tesela,version:1,licencia:capa.licentie,referencia:`${tesela}.json`,experimental:true,rasgos,
}));
