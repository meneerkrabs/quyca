import { open } from '../test/browser.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { MAPA } from '../src/continente/red.js';
const [dir, ...ciudades] = process.argv.slice(2);
const js = (
  await build({ entryPoints: ['src/drive/control.js'], bundle: true, write: false, globalName: 'prueba' })
).outputFiles[0].text;
for (const ciudad of ciudades) {
  const ruta = JSON.parse(readFileSync(`${dir}/${ciudad}.json`));
  const { page, close, errors } = await open({
    mobile: true,
    query: `test&nivel=medio&lugar=${ciudad}&mapa=${MAPA}`,
  });
  try {
    await page.addScriptTag({ content: js });
    await page.evaluate(async (r) => {
      const { ctx, gestor } = quyca,
        { player: p, world: w } = ctx;
      performance.setResourceTimingBufferSize(20000);
      // Distinguir una precarga cancelada por salir del radio de una descarga fallida.
      const original = window.fetch;
      window.canceladas = [];
      window.fetch = async (url, opciones) => {
        try {
          return await original(url, opciones);
        } catch (e) {
          if (e.name === 'AbortError' && opciones?.signal?.aborted) canceladas.push(String(url));
          throw e;
        }
      };
      ctx.paused = true;
      const input = {},
        yaw = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
      // Cargar el punto inicial elegido por el grafo antes de arrancar el motor.
      Object.assign(p, { x: r[0].x, z: r[0].z, yaw: yaw(r[0], r[1]), speed: 0 });
      await gestor.inicio(AbortSignal.timeout(30000));
      const drive = prueba.controller({
        ...ctx,
        input,
        world: {
          space: w.space,
          limitar: w.limitar,
          spawn: { x: r[0].x, z: r[0].z, yaw: yaw(r[0], r[1]), vehicle: 'motor' },
        },
      });
      let i = 1,
        d = 0,
        ultimo = 0,
        quieto = 0;
      const m = (window.medidas = {
        choques: [],
        sinVia: 0,
        sinSuelo: 0,
        maxSalto: 0,
        maxPendiente: 0,
        maxPausa: 0,
        segundos: 0,
        esperas: 0,
        tri: 0,
        calls: 0,
      });
      ctx.bus.on('hit', (e) => m.choques.push({ ...e, x: p.x, z: p.z, d }));
      let antes = performance.now();
      function medir() {
        const t = performance.now();
        m.maxPausa = Math.max(m.maxPausa, t - antes);
        antes = t;
        ctx.paused = false;
        quyca.step(0);
        ctx.paused = true;
        m.tri = Math.max(m.tri, quyca.info.triangles);
        m.calls = Math.max(m.calls, quyca.info.calls);
        requestAnimationFrame(medir);
      }
      requestAnimationFrame(medir);
      const angulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      window.avanza = async (limite) => {
        while (d < limite) {
          const a = r[i - 1],
            b = r[i],
            l = b.d - a.d;
          d = a.d + ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / l;
          if (d >= b.d - 0.15) {
            if (i === r.length - 1) return 'fin';
            i++;
            continue;
          }
          if (d > ultimo + 25 || quieto > 2) {
            gestor.actualizar();
            ultimo = d;
            if (quieto > 2 && w.esperando) {
              m.esperas++;
              await new Promise(requestAnimationFrame);
            } else if (performance.now() - antes > 22) await new Promise(requestAnimationFrame);
          }
          let v = 14;
          for (let j = i; j < r.length - 1 && r[j].d - d < 40; j++) {
            const giro = Math.abs(angulo(yaw(r[j], r[j + 1]) - yaw(r[j - 1], r[j])));
            v = Math.min(v, Math.sqrt(12 / Math.max(0.04, giro) + 10 * Math.max(0, r[j].d - d - 6)));
          }
          const mira = Math.max(2.5, p.speed * 0.55),
            objetivo = d + mira;
          let j = i;
          while (j < r.length - 1 && r[j].d < objetivo) j++;
          const u = r[j - 1],
            q = r[j],
            f = (objetivo - u.d) / (q.d - u.d);
          const giro = angulo(p.yaw - yaw(p, { x: u.x + (q.x - u.x) * f, z: u.z + (q.z - u.z) * f }));
          const tope = Math.min(0.58, Math.atan(14.6 / (1 + p.speed * p.speed)));
          input.steer = Math.max(-1, Math.min(1, Math.atan((2.92 * Math.sin(giro)) / mira) / tope));
          input.throttle = Math.min(1, Math.max(0, v - p.speed));
          input.brake = Math.min(1, Math.max(0, p.speed - v));
          const { x, y, z } = p;
          drive.update(1 / 30);
          m.segundos += 1 / 30;
          const paso = Math.hypot(p.x - x, p.z - z),
            salto = Math.abs(p.y - y);
          quieto = paso < 0.01 ? quieto + 1 : 0;
          if (!w.space.at(p.x, p.z)) {
            m.sinVia += paso;
            m.primero ??= { x, z, d };
          }
          if (!w.listo(p.x, p.z) || !Number.isFinite(p.y)) {
            m.sinSuelo++;
            m.hueco ??= {
              x: p.x,
              z: p.z,
              d,
              id: b.id,
              y: p.y,
              listo: w.listo(p.x, p.z),
              suelo: w.space.ground(p.x, p.z),
              anterior: [x, y, z],
              bloques: [...w.blocks.values()]
                .filter((t) => Math.abs(t.x - p.x) < 650 && Math.abs(t.z - p.z) < 650)
                .map((t) => [t.key, t.nivel, t.pedido]),
            };
          }
          if (paso > 0.05 && salto / paso > m.maxPendiente) {
            m.maxPendiente = salto / paso;
            m.cuesta = { x, z, d, via: b.via, id: b.id };
          }
          if (salto > m.maxSalto) m.salto = { x, z, d, id: b.id };
          m.maxSalto = Math.max(m.maxSalto, salto);
          m.d = d;
          if (quieto > 240 || Math.hypot(p.x - b.x, p.z - b.z) > l + 15 || m.segundos > r.at(-1).d)
            return { x, z, d, b, quieto, esperando: w.esperando };
        }
      };
    }, ruta);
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
      if (!workers.length) throw Error('Sin medición de trabajadores');
      const lotes = await page.evaluate(() => quyca.info.bytes);

      const total = pagina + workers.reduce((a, b) => a + b, 0) + lotes;

      return total;
    }

    const memoriaMB = [];
    for (let fin = 10000; ; fin += 10000) {
      const estado = await page.evaluate((d) => avanza(d), fin);
      memoriaMB.push((await memoria()) / 1e6);
      const m = await page.evaluate(() => {
        const recursos = performance
          .getEntriesByType('resource')
          .filter((e) => e.name.includes('/quyca-mapa/'));
        return { ...medidas, canceladas, descargas: recursos.map((e) => e.name) };
      });
      const indice = JSON.parse(readFileSync(dir + '/indice.json'));
      const pendientes = [...m.canceladas];
      m.completas = m.descargas.filter((url) => {
        const i = pendientes.indexOf(url);
        if (i < 0) return true;
        pendientes.splice(i, 1);
        return false;
      });
      m.indice = readFileSync(dir + '/indice.json').byteLength;
      m.bytes = m.completas.reduce(
        (s, url) => s + (indice.teselas.find((t) => url.endsWith(t.archivo))?.bytes ?? 0),
        0,
      );
      writeFileSync(`${dir}/${ciudad}-prueba.json`, JSON.stringify({ m, estado, memoriaMB, errors }));
      console.log(ciudad, m.d, memoriaMB.at(-1), estado, m.choques.at(-1));
      if (estado) {
        if (
          estado !== 'fin' ||
          errors.some((e) => !m.canceladas.some((url) => e === url + ': net::ERR_ABORTED')) ||
          m.sinSuelo ||
          m.sinVia ||
          m.choques.length ||
          Math.max(...memoriaMB) >= 250 ||
          m.tri > 600000 ||
          m.calls > 120
        )
          process.exitCode = 1;
        break;
      }
    }
  } finally {
    await close();
  }
}
