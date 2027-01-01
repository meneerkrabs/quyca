// Prueba optativa con la tesela nacional que no está en la muestra pequeña de CI.
import assert from 'node:assert/strict';
import { open } from '../test/browser.mjs';
import { join } from 'node:path';
const mapa = 'https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/';
for (const mobile of [true, false])
  for (const [dia, hora, nombre] of [
    [1, 7, 'lunes'],
    [0, 14, 'domingo'],
  ]) {
    const { page, errors, close } = await open({
      mobile,
      query: `test&lugar=simon-bolivar&nivel=${mobile ? 'laag' : 'hoog'}&mapa=${mapa}&dia=${dia}&hora=${hora}`,
    });
    try {
      await page.waitForFunction(() => quyca.frames > 95 && quyca.ctx.scene.getObjectByName('Lago'));
      // Llegada a pie: verificar también subir y bajar en el estacionamiento real.
      await page.waitForFunction(() => quyca.ctx.drive.parked && quyca.ctx.player.mode === 'voet');
      const inicio = await page.evaluate(() => {
        const { player, drive, bus } = quyca.ctx;
        const inicio = { x: player.x, z: player.z, yaw: player.yaw };
        bus.emit('teleport', drive.parked);
        return inicio;
      });
      await page.keyboard.press('e');
      await page.waitForFunction(() => quyca.ctx.player.mode === 'voertuig');
      await page.keyboard.press('e');
      await page.waitForFunction(() => quyca.ctx.player.mode === 'voet');
      await page.evaluate((pos) => quyca.ctx.bus.emit('teleport', pos), inicio);
      await page.keyboard.down('w');
      await page.waitForFunction(() => Math.abs(quyca.ctx.player.z - 983081.3) > 3.4, null, {
        timeout: 5000,
      });
      await page.keyboard.up('w');
      await page.waitForTimeout(360);
      const { width, height } = page.viewportSize();
      if (process.env.FOTOS)
        await page.screenshot({ path: join(process.env.FOTOS, `${nombre}-${width}x${height}.png`) });
      const info = await page.evaluate(() => quyca.info);
      console.log({ nombre, width, info });
      assert.ok(info.calls < 120 && info.triangles < 600000);
      if (!mobile || dia !== 0) continue;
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
        assert.ok(total < 250e6);
        return total;
      }

      const inicial = await memoria();
      const pixeles = await page.evaluate(async () => {
        const { ctx } = quyca;
        ctx.paused = true;
        const gl = ctx.renderer.getContext();
        const foto = () =>
          new Promise((ok) =>
            requestAnimationFrame(() => {
              const w = gl.drawingBufferWidth,
                h = gl.drawingBufferHeight,
                rgba = new Uint8Array(w * h * 4);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
              ok(new Uint32Array(rgba.buffer));
            }),
          );
        const cambios = {};
        const parque = ctx.scene.getObjectByName('Lago').parent;
        for (const nombre of ['Lago', 'Bosque', 'people']) {
          const materiales = new Set();
          parque.traverse((m) => {
            if (m.name === nombre) materiales.add(m.material);
          });
          const antes = await foto();
          for (const m of materiales) m.visible = false;
          const sin = await foto();
          for (const m of materiales) m.visible = true;
          const con = await foto();
          cambios[nombre] = con.reduce((n, v, i) => n + Number(v === antes[i] && v !== sin[i]), 0);
        }
        ctx.paused = false;
        return cambios;
      });
      console.log({ pixeles });
      for (const n of Object.values(pixeles)) assert.ok(n > 10);
      const boton = (texto) => page.getByRole('button', { name: texto }).first();
      await boton(/Fietsen|Bicicleta/).click();
      await page.waitForFunction(() => quyca.ctx.player.bici);
      await boton(/Afstappen|Bajar$/).click();
      await boton(/Joggen|Trotar/).click();
      await page.waitForFunction(() => quyca.ctx.player.trote);
      const mover = async (x, z) =>
        page.evaluate(
          ([x, z]) => {
            const { player, world } = quyca.ctx;
            const [X, Z] = world.parque.d.origen;
            Object.assign(player, { x: X + x, z: Z + z, speed: 0 });
          },
          [x, z],
        );
      await mover(82, -24);
      await boton(/Zitten|Sentarse/).click();
      await page.waitForFunction(() => quyca.ctx.player.sentado);
      await boton(/Opstaan|Levantarse/).click();
      await mover(82, -13);
      await boton(/Arepa kopen|Comprar arepa/).click();
      await page.getByText(/Arepa gegeten|Comiste una arepa/).waitFor();
      await mover(76, -19);
      await boton(/Waterfiets · 4|Bote de pedal · 4/).click();
      await page.waitForFunction(() => quyca.ctx.player.bote?.plazas === 4);
      const partida = await page.evaluate(() => ({ ...quyca.ctx.player }));
      await page.keyboard.down('w');
      await page.keyboard.down('a');
      await page.waitForFunction((yaw) => quyca.ctx.player.yaw > yaw + 0.21, partida.yaw, { timeout: 4000 });
      await page.keyboard.up('a');
      await page.waitForFunction((x) => quyca.ctx.player.x < x - 3, partida.x, { timeout: 6000 });
      await page.keyboard.up('w');
      const popa = await page.evaluate(() => {
        const { player: p, camera } = quyca.ctx;
        const c = camera.clone();
        c.updateMatrixWorld();
        return [-1, 1].map((lado) => {
          const u = Math.sin(p.yaw),
            v = Math.cos(p.yaw);
          return c.position
            .clone()
            .set(p.x + 1.92 * u + lado * 0.66 * v, p.y + 0.08, p.z + 1.92 * v - lado * 0.66 * u)
            .project(c).y;
        });
      });
      assert.ok(
        popa.every((y) => y > -0.68 && y < 0),
        `Popa fuera de los controles: ${popa}`,
      );
      if (process.env.FOTOS) await page.screenshot({ path: join(process.env.FOTOS, 'pedales.png') });
      await boton(/Terug naar steiger|Volver al muelle/).click();
      await page.waitForFunction(
        () => !quyca.ctx.player.busy && quyca.ctx.drive.space.free(quyca.ctx.player),
      );
      assert.equal(await page.evaluate(() => quyca.ctx.player.x), partida.bote.regreso.x);
      const ciclos = [];
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => {
          quyca.ctx.paused = true;
          quyca.ctx.player.x += 5250;
        });
        await page.waitForFunction(() => !quyca.ctx.world.parque && !quyca.ctx.scene.getObjectByName('Lago'));
        await page.evaluate(() => {
          quyca.ctx.player.x -= 5250;
        });
        await page.waitForFunction(
          () =>
            quyca.ctx.scene.getObjectByName('Lago') &&
            quyca.ctx.world.listo(quyca.ctx.player.x, quyca.ctx.player.z),
        );
        await page.waitForTimeout(1300);
        ciclos.push(await memoria());
      }
      console.log({ inicial, ciclos });
      assert.ok(ciclos.at(-1) < ciclos[0] + 12e6);
    } finally {
      await close();
      assert.deepEqual(
        errors.filter((e) => !e.includes('ERR_ABORTED')),
        [],
      );
    }
  }
