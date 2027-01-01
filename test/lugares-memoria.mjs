// Prueba nacional sin red externa. Recibe los directorios de las versiones ya verificadas.
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const [mapa, edificios, lugares, fotos, vias] = process.argv.slice(2);
const s = await serve(0, '/quyca/');
const browser = await chromium.launch({
  channel: process.env.CANAL === 'shell' ? undefined : process.env.CANAL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-mock-keychain', '--enable-precise-memory-info'],
});
const errores = [];
try {
  for (const mobile of [true]) {
    const ancho = mobile ? 390 : 1280;
    const page = await browser.newPage({
      viewport: { width: ancho, height: mobile ? 844 : 720 },
      isMobile: mobile,
      hasTouch: mobile,
    });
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

      return { pagina, workers, lotes, total };
    }

    page.on('pageerror', (e) => {
      errores.push(e.message);
      console.log(e.message);
    });
    await page.route(
      (u) => u.pathname.startsWith('/fuente/'),
      async (r) => {
        const [clave, ...partes] = new URL(r.request().url()).pathname.split('/fuente/')[1].split('/');
        const base = { mapa, edificios, lugares, vias }[clave];
        assert.ok(base && partes.every((p) => /^[\w.-]+$/.test(p) && p !== '..'));
        await r.fulfill({ path: resolve(base, ...partes) }).catch(() => {});
      },
    );
    for (const ciudad of ['bogota', 'medellin', 'barranquilla', 'simon-bolivar']) {
      // El destino histórico de Barranquilla no tiene lugares en 150 m. Medir también el corredor comercial del centro.
      if (ciudad === 'barranquilla') {
        await page.goto(new URL('/fuente/lugares/pistas.json', s.url).href);
        await page.evaluate(() =>
          localStorage.setItem(
            'quyca.test.game.continente',
            JSON.stringify({ x: 787920, z: 280700, yaw: 0 }),
          ),
        );
      }
      await page.goto(
        s.url +
          '?test&lugar=' +
          (ciudad === 'barranquilla' ? 'continuar' : ciudad) +
          '&nivel=laag&mapa=/fuente/mapa/&edificios=/fuente/edificios/&vias=/fuente/vias/&lugares=/fuente/lugares/',
      );
      await page.waitForFunction(
        () =>
          window.quyca?.frames > 30 &&
          [...quyca.ctx.lugares.capa.datos.values()].some((t) => t.lista?.length),
      );
      if (ciudad === 'simon-bolivar') await page.waitForFunction(() => !!quyca.ctx.world.parque);
      await page.waitForTimeout(2400);
      for (let i = 0; i < 3; i++) {
        const datos = await page.evaluate(() => {
          const { world: w, lugares: v } = quyca.ctx;
          const duplicados = v.visibles().filter((l) => w.parque?.dentro(l.x, l.z)).length;
          const perfiles = [...w.tiles.values()].filter((t) => t.perfil).length;
          const ampliados = [...w.blocks.values()].filter((b) => b.ampliado).length;
          return { ...quyca.info, perfiles, ampliados, duplicados, frentes: v.visibles().length };
        });
        const muestra = await memoria();
        console.log(JSON.stringify({ ciudad, ...datos, ...muestra }));
        assert.equal(datos.duplicados, 0);
        assert.ok(datos.calls <= 120);
        assert.ok(muestra.total <= (ciudad === 'simon-bolivar' ? 205e6 : 215e6));
        if (i === 2) {
          assert.ok(datos.perfiles > 0);
          assert.ok(datos.ampliados > 0);
        }
        await page.waitForTimeout(500);
      }
    }
    await page.close();
  }
  assert.deepEqual(errores, []);
} finally {
  await browser.close();
  s.close();
}
