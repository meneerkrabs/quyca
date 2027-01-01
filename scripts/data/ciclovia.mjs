import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const url = 'https://datosabiertos.bogota.gov.co/dataset/cc17612d-4a90-4760-8933-e4b390658106/resource/f6b74b85-c991-4177-9fc2-a2ca7a22fe22/download/geojson.geojson';
const bytes = process.argv[2] ? await readFile(process.argv[2]) : execFileSync('curl',['-fsSL','--max-time','60',url]);
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256,'5500f87be646e6505ff8076e6bf974c95ff114546833b207b506c5d6c003b694');
const { features } = JSON.parse(bytes);
const tramo = id => features.find(f => f.properties.identificador_del_tramo === id);
const { properties:p, geometry } = tramo('TRM08');
assert.equal(p.Estado,'Activa domingos y festivos');
assert.equal(p.Horario,'7:00 a 14:00');
// Recorte hasta la proyección del extremo de TRM11 sobre el eje de la Séptima.
const puntos = geometry.coordinates[1].slice(0,7);
const [x,y] = puntos.at(-1), [u,v] = geometry.coordinates[1][7];
const [a,b] = tramo('TRM11').geometry.coordinates[0].at(-1);
const t = ((a-x)*(u-x)+(b-y)*(v-y))/((u-x)**2+(v-y)**2);
assert.ok(t>0 && t<1);
puntos.push([x+t*(u-x),y+t*(v-y)].map(n=>Number(n.toFixed(8))));
const datos = {
  bron:'IDRD, Ciclovía. Bogotá D.C., TRM08 (recorte con TRM11), EPSG:4686',
  licentie:'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
  url, sha256, consulta:'2027-01-01', version:p.Fecha_Actualizacion, horario:p.Horario, estado:p.Estado, puntos,
};
await writeFile('data/bogota/ciclovia.json', JSON.stringify(datos,null,2)+'\n');
