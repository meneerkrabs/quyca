// Capa experimental: no publicar. No se usan las respuestas de control.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { valida } from '../../src/bogota/ficha.js';
const raiz=process.argv[2], tesela='-732_71';
const archivo=readdirSync(`${raiz}/huellas`).find(p=>p.startsWith(tesela+'.0.') && p.endsWith('.json'));
const edificios=JSON.parse(readFileSync(`${raiz}/huellas/${archivo}`));
const colores={blanco:0xefece2,gris:0x989797,amarillo:0xf9cd73,azul:0x548abe,verde:0x89ac74,
  rojo:0xb65543,naranja:0xcb764e,marron:0x905742,rosa:0xe8a299};
const fichas=[];
for (const {enlace:e,lector,campos:c} of Object.values(JSON.parse(readFileSync(`${raiz}/lecturas.json`)))) {
  if (!(e.confianza>=.6)) continue;
  const ring=edificios[e.huella].ring;
  const extremos=[ring[e.arista],ring[(e.arista+1)%ring.length]];
  const filas=c.vanos.split('/');
  // Si el modelo se contradice, el conteo de pisos manda. No inventar ventanas observadas.
  const vanos=Array.from({length:c.pisos},(_,i)=>filas[i]||'-').join('/');
  const f={...e,extremos,lector,version:1,nivel:'B',experimental:true,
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
