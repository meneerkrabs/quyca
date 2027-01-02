import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const {page,errors,close}=await open({query:'test&lugar=bogota&nivel=medio&dia=2&hora=12',mobile:true});
try {
  const datos=()=>page.evaluate(()=>{
    const {ctx,info}=quyca;
    return {...ctx.vida.datos(),cielo:ctx.scene.background.getHex(),...info};
  });
  const dia=await datos();
  assert.ok(dia.autos>0 && dia.gente>0 && dia.calls<=120 && dia.triangles<=600000);
  await page.goto(page.url().replace('hora=12','hora=2'));
  await page.waitForFunction(()=>window.quyca?.frames>5);
  const noche=await datos();
  assert.ok(noche.autos<dia.autos && noche.gente<dia.gente);
  assert.notEqual(noche.cielo,dia.cielo);
  assert.deepEqual(errors,[]);
} finally { await close(); }
