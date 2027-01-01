// Extracción fuera del juego. No se incluyen campos personales ni enlaces internos.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const bron='https://gis.transmilenio.gov.co/arcgis/rest/services/ConsultaSubgerenciaPlanificacionSITP/Consulta_Planificacion_SITP/FeatureServer';
const datos={bron,licentie:'CC BY 4.0, TRANSMILENIO S.A.',fecha:'2027-01-01',crs:'EPSG:4326',version:1};
for(const [id,nombre,total,clave] of [[11,'estaciones',4,'num_est'],[13,'pilonas',23,'id_pilona'],[14,'tramos',3,'id_subtram']]) {
  const url=`${bron}/${id}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson`;
  const res=await fetch(url,{signal:AbortSignal.timeout(25000)});
  assert.ok(res.ok);
  const {features}=await res.json();
  assert.equal(features.length,total);
  datos[nombre]=features.map(({properties:p,geometry:g})=>({id:p[clave],nombre:p.nom_est,tramo:p.id_subtram,metros:p.long_traz,xy:g.coordinates})).sort((a,b)=>a.id-b.id);
}
const json=JSON.stringify(datos,null,2)+'\n';
const sha=createHash('sha256').update(json).digest('hex');
console.log(sha,datos.tramos.map(t=>t.metros),datos.pilonas.map(p=>p.id));
assert.equal(sha,'4aea08d9947a8c33c834a09027c4dede8a94faf75311a1a63a410803ff1dbd1c','Cambió la fuente. Revisar antes de actualizar la copia.');
await writeFile('data/bogota/cable.json',json);
