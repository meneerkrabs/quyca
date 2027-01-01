// Investigación manual, fuera del juego. Solo se imprime una tabla de metadatos.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const fuente='https://datosabiertos.bogota.gov.co/dataset/40394ae2-c9b6-4ed9-b87f-ca357e401693/resource/6048ccbe-1207-4b12-8ff8-b54100d1df50/download/murosintervenidos.json';
const sha='24a0a969ebbb7f573b5def4ca3387a4a93009d4ae001ef6f0263fc05c99d445e';
async function descargar() {
  const r=await fetch(fuente,{signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
const datos=process.argv[2] ? await readFile(process.argv[2]) : await descargar();
const huella=createHash('sha256').update(datos).digest('hex');
if(huella!==sha) throw Error(`Cambió la fuente: ${huella}. Revisar antes de usar.`);
const {features}=JSON.parse(datos);
const filas=features.map(f=>f.attributes).filter(f=>['La Candelaria','Santa Fe'].includes(f.LECNOMLOC))
  .sort((a,b)=>a.OBJECTID-b.OBJECTID);
console.log('SCRD, Muro Intervenido - Distrito Grafiti. Bogotá D.C. (CC BY 4.0). Selección por localidad.');
console.log(fuente,sha,`${filas.length} de ${features.length}`);
for(const f of filas) console.log(`| ${f.OBJECTID} | ${f.LECNOMLOC} | ${f.LECNOMARTI} | ${f.LECTITOBRA} | ${f.LECANIO} |`);
