import { open } from '../../test/browser.mjs';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const raiz=process.argv[2], mapa='https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/';
for (const nombre of ['antes','despues','movil']) {
  const mobile = nombre==='movil';
  const {page,close,errors}=await open({
    mobile, query:`test&hora=12&nivel=${mobile?'laag':'escritorio'}&lugar=7.120878977580847,-73.12381786466449&mapa=${mapa}`+
      (nombre!=='antes'?'&fachadas=-732_71':''),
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
      const x=970565.682,z=709348.661,h=world.height(x,z)+1.72;
      const cam=camera.clone();
      cam.position.set(x-origen.x,h,z-origen.z);
      cam.fov=62;cam.updateProjectionMatrix();
      cam.lookAt(x+1.798-origen.x,h+1.8,z+6.469-origen.z);
      renderer.render(scene,cam);
      return {lotes,h,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,png:renderer.domElement.toDataURL()};
    });
    console.log(nombre,resultado.lotes,resultado.h,errors.slice(0,2));
    writeFileSync(`${raiz}/${nombre}.png`,Buffer.from(resultado.png.split(',')[1],'base64'));
    assert.equal(resultado.lotes>0,nombre!=='antes');
    assert.deepEqual(errors,[]);
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      // Contar también las memorias aisladas de los trabajadores. No confundir esta
      // suma con la memoria residente de todo el proceso de Chrome.
      const sesiones = new Set(),
        pendientes = new Map();
      let secuencia = 0;
      cdp.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => {
        if (targetInfo.type === 'worker') sesiones.add(sessionId);
      });
      cdp.on('Target.detachedFromTarget', ({ sessionId }) => sesiones.delete(sessionId));
      cdp.on('Target.receivedMessageFromTarget', ({ message }) => {
        const { id, result } = JSON.parse(message);
        pendientes.get(id)?.(result);
        pendientes.delete(id);
      });
      await cdp.send('Target.setAutoAttach', {
        autoAttach: true,
        waitForDebuggerOnStart: false,
        flatten: false,
      });
      function comando(sessionId, method) {
        const id = ++secuencia;
        return new Promise((resolve, reject) => {
          const reloj = setTimeout(() => reject(Error('Tiempo agotado: ' + method)), 8000);
          pendientes.set(id, (r) => {
            clearTimeout(reloj);
            resolve(r);
          });
          cdp
            .send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method }) })
            .catch(reject);
        });
      }
      async function memoria() {
        const bytes = (h) => h.usedSize + h.embedderHeapUsedSize + h.backingStorageSize;
        await cdp.send('HeapProfiler.collectGarbage');
        const pagina = bytes(await cdp.send('Runtime.getHeapUsage'));
        const workers = [];
        for (const s of sesiones) {
          await comando(s, 'HeapProfiler.collectGarbage');
          workers.push(bytes(await comando(s, 'Runtime.getHeapUsage')));
        }
        const lotes = await page.evaluate(() => quyca.info.bytes);
        console.log({ pagina, workers, lotes });
        assert.ok(workers.length > 0);
        const total = pagina + workers.reduce((a, b) => a + b, 0) + lotes;
        assert.ok(total < 215e6);
        return total;
      }

      console.log(resultado.calls,resultado.triangles,await memoria());
      assert.ok(resultado.calls<=120 && resultado.triangles<=600000);
    }
  } finally {await close();}
}
