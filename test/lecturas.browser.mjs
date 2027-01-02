import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Dos encuadres de la misma tesela nacional. Mismo sol, lente y punto de vista.
const vistas = [
  [1020,39456,865590.07,990225.74,865584.52,990221.84],
  [1122,40253,865686.26,989850.02,865692.67,989852.64],
];
// Una esquina recortada por la vía y una huella de la segunda capa. Si los
// lotes base ocupan 32 MB antes de ampliarse, la segunda nunca aparece.
const barrio = [
  [10140,39407,865941.18,990336.35,865937.5,990332.01],
  [10004,1019145,865694.56,990358.45,865690.37,990365.99],
];
for (const nombre of ['antes','despues','movil','barrio']) {
  const extra = nombre==='barrio';
  const mobile = nombre==='movil' || extra;
  const lugar = extra ? '4.593582361093251,-74.07061126237613' : '4.5962,-74.0723';
  const consultas = [];
  const {page,close,errors}=await open({
    mobile, query:`test&hora=12&nivel=${mobile?'laag':'escritorio'}&lugar=${lugar}&mapa=https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/`+
      (extra?'&edificios=https://meneerkrabs.github.io/quyca-edificios/edificios/v1/&vias=https://meneerkrabs.github.io/quyca-vias/vias/v1/':'')+
      (nombre==='antes'?'&fachadas=no':''),
    beforeNavigation:async page=>page.on('response',r=>{
      if (r.url().includes('/data/fachadas/')) consultas.push(r.url().split('/').at(-1));
    }),
  });
  try {
    if (extra) {
      await page.waitForFunction(ids=>ids.every(id=>quyca.ctx.world.buildings.some(b=>b.id===id)),barrio.map(v=>v[1]));
      assert.ok(await page.evaluate(()=>quyca.ctx.world.buildings.some(b=>b.fachada==='C')));
    } else await page.waitForFunction(()=>quyca.frames>80 && quyca.ctx.world.buildings.some(b=>b.id===39456));
    assert.deepEqual(consultas,nombre==='antes'?[]:['-741_45.json']);
    let resultado;
    for (const [id,huella,...pose] of extra ? barrio : vistas) {
      resultado=await page.evaluate(([huella,x,z,a,b])=>{
        const {scene,renderer,camera,world,origen}=quyca.ctx;
        const h=world.height(x,z)+1.8;
        const cam=camera.clone();
        cam.position.set(x-origen.x,h,z-origen.z);
        cam.fov=65;cam.updateProjectionMatrix();
        cam.lookAt(a-origen.x,h+.45,b-origen.z);
        renderer.render(scene,cam);
        return {nivel:world.buildings.find(b=>b.id===huella)?.fachada,
          ids:world.buildings.filter(b=>b.fachada).map(b=>b.id),
          calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,png:renderer.domElement.toDataURL()};
      },[huella,...pose]);
      console.log(nombre,id,resultado.nivel,resultado.ids.length,resultado.calls,resultado.triangles,errors.slice(0,2));
      if (process.env.FOTOS) writeFileSync(`${process.env.FOTOS}/${id}-${nombre}.png`,Buffer.from(resultado.png.split(',')[1],'base64'));
      assert.equal(resultado.nivel,nombre==='antes'?undefined:'B');
      assert.deepEqual(errors,[]);
      if (mobile) assert.ok(resultado.calls<=120 && resultado.triangles<=600000);
    }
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