import { open } from '../../test/browser.mjs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Pasar la ubicación privada de las tomas, nunca los originales ni las URL al juego.
const [raiz,destino,nombre] = process.argv.slice(2);
assert.ok(['antes','despues','noche'].includes(nombre));
const ids = [10005,10022,10125,10213,10214,10221,10266,10281,10296,10300,10366,10483];
const calles = [10005,10266,10483];
const lista = JSON.parse(readFileSync(`${raiz}/entregadas.json`)).filter(f=>ids.includes(f.id));
assert.equal(lista.length,ids.length);
mkdirSync(destino,{recursive:true});
const hora = nombre==='noche' ? 21 : 12;
const {page,close,errors} = await open({
  query:`test&hora=${hora}&nivel=escritorio&lugar=4.5962,-74.0723&mapa=https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/`,
  beforeNavigation:p=>p.setViewportSize({width:1920,height:1080}),
});
try {
  await page.waitForFunction(ids=>ids.every(id=>quyca.ctx.world.buildings.some(b=>b.id===id)),lista.map(f=>f.huella));
  for (const {id,huella,extremos,vistas} of lista) {
    for (const calle of [false,true]) {
      if (calle && (!calles.includes(id) || nombre!=='despues')) continue;
      const resultado = await page.evaluate(({huella,extremos,camara,calle})=>{
        const {scene,renderer,camera,world,origen} = quyca.ctx;
        const [[a,b],[c,d]] = extremos, [x,z] = camara, h = world.height(x,z)+1.68;
        const cam = camera.clone(), giro = calle ? .85 : 0;
        cam.position.set(x-origen.x,h,z-origen.z);
        cam.fov=68;
        cam.aspect=16/9;
        cam.updateProjectionMatrix();
        cam.lookAt((a+c)/2+giro*(c-a)-origen.x,h+(calle ? .45 : 1.1),(b+d)/2+giro*(d-b)-origen.z);
        renderer.render(scene,cam);
        return {nivel:world.buildings.find(b=>b.id===huella)?.fachada,
          imagen:renderer.domElement.toDataURL('image/jpeg',.92)};
      },{huella,extremos,camara:vistas[0].camara,calle});
      if (nombre!=='antes') assert.equal(resultado.nivel,'B');
      writeFileSync(`${destino}/${id}-${calle?'calle':nombre}.jpg`,Buffer.from(resultado.imagen.split(',')[1],'base64'));
    }
  }
  assert.deepEqual(errors,[]);
} finally { await close(); }
