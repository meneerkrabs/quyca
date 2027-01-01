import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// Treinta minutos de simulación, cámara fija y todas las calles.
for(const [seed,base] of [[715,767],[136,768],[120,769]]) {
  const resultado=JSON.parse(execFileSync(process.execPath,['scripts/medir-trafico.mjs'],{
    env:{...process.env,SEMILLA:String(seed)},encoding:'utf8',maxBuffer:8e6
  }));
  console.log(JSON.stringify(resultado));
  const {red,roces,inmovil,deriva,v,pasos}=resultado;
  assert.ok(red<=60 && roces===0 && inmovil===0 && deriva<=2.29 && v[1]>=5.5 && pasos.motor+pasos.scooter>=base*.7);
}
