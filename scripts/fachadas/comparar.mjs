import { open } from '../../test/browser.mjs';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const raiz=process.argv[2], mapa='https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/';
for (const nombre of ['antes','despues']) {
  const {page,close,errors}=await open({
    query:`test&hora=12&nivel=escritorio&lugar=7.120681127135998,-73.12346519764274&mapa=${mapa}`+
      (nombre==='despues'?'&fachadas=-732_71':''),
    beforeNavigation:async page=>{
      await page.route('**/data/fachadas/-732_71.json',r=>r.fulfill({path:raiz+'/-732_71.json',contentType:'application/json'}));
    },
  });
  try {
    await page.waitForFunction(()=>quyca.frames>80 && quyca.ctx.world.buildings.some(b=>b.id===1841));
    const resultado=await page.evaluate(()=>{
      const {scene,renderer,camera,world,origen}=quyca.ctx;
      let lotes=0;
      scene.traverse(o=>{if(o.material?.name==='Pañete de la Carrera 3') lotes++;});
      const x=970561,z=709349,h=world.height(x,z)+1.72;
      const cam=camera.clone();
      cam.position.set(x-origen.x,h,z-origen.z);
      cam.fov=62;cam.updateProjectionMatrix();
      cam.lookAt(x+5-origen.x,h+2,z+7-origen.z);
      renderer.render(scene,cam);
      return {lotes,h,png:renderer.domElement.toDataURL()};
    });
    console.log(nombre,resultado.lotes,resultado.h,errors.slice(0,2));
    writeFileSync(`${raiz}/${nombre}.png`,Buffer.from(resultado.png.split(',')[1],'base64'));
    assert.equal(resultado.lotes>0,nombre==='despues');
  } finally {await close();}
}
