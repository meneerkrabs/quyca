import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const { page, errors, close } = await open({ query: 'test&lugar=bogota&nivel=medio', mobile: true });
try {
  assert.ok(await page.evaluate(() => !!quyca.ctx.world.tiles), 'Modo continental');
  await page.waitForFunction(() => quyca.ctx.world.buildings.length > 0);
  const info = await page.evaluate(() => ({
    ...quyca.info,
    host: quyca.ctx.net.host,
    altura: quyca.ctx.player.y,
  }));
  assert.ok(info.altura > 2500 && !info.host);
  assert.ok(info.calls <= 120 && info.triangles <= 600000);
  console.log(info);

  await page.waitForFunction(() => quyca.frames > 55);
  // Comparar imágenes consecutivas congeladas, con y sin el material de las casas.
  const pixeles = await page.evaluate(async () => {
    const { ctx } = quyca;
    const gl = document.querySelector('#wereld canvas').getContext('webgl2');
    const materiales = new Set();
    ctx.scene.traverse((m) => {
      if (!m.geometry?.attributes.surface) return;
      if (!Number.isFinite(m.geometry.boundingSphere?.radius)) throw Error('Casa sin esfera finita');
      materiales.add(m.material);
    });
    const foto = () => new Promise((resolve) => requestAnimationFrame(() => {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const rgba = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      resolve(new Uint32Array(rgba.buffer));
    }));
    ctx.paused = true;
    try {
      const antes = await foto();
      for (const m of materiales) m.visible = false;
      const sin = await foto();
      for (const m of materiales) m.visible = true;
      const con = await foto();
      return con.reduce((n, v, i) => n + Number(v === antes[i] && v !== sin[i]), 0);
    } finally {
      for (const m of materiales) m.visible = true;
      ctx.paused = false;
    }
  });
  assert.ok(pixeles > 500, `Píxeles de casas en Bogotá: ${pixeles}`);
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
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  function comando(sessionId, method) {
    const id = ++secuencia;
    return new Promise((resolve, reject) => {
      const reloj = setTimeout(() => reject(Error('Tiempo agotado: ' + method)), 8000);
      pendientes.set(id, (r) => {
        clearTimeout(reloj);
        resolve(r);
      });
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method }) }).catch(reject);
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
  const ciudad = await page.evaluate(() => ({ ...quyca.info, n: quyca.ctx.world.tiles.get('-741_45').edificios }));
  assert.equal(ciudad.n, 41329);
  assert.ok(ciudad.calls <= 120 && ciudad.triangles <= 600000);
  console.log('Bogotá', ciudad, await memoria());
  await page.keyboard.press('m');
  assert.ok(await page.getByText('Medellín', { exact: true }).isDisabled());
  const buscador = page.locator('.co-panel input');
  await buscador.fill('salento');
  assert.equal(await page.locator('.co-panel button').filter({ hasText: 'Cali' }).count(), 0);
  await page.evaluate(() => (window.antesDelViaje = quyca.ctx));
  await page.getByText('Salento', { exact: true }).click();
  await page.waitForFunction(() => window.quyca?.ctx.world.tiles.has('-756_46') && quyca.frames > 25);
  assert.ok(
    await page.evaluate(() => window.antesDelViaje === quyca.ctx),
    'Viajar sin reiniciar ni perder la partida',
  );
  const comenzar = () =>
    page.evaluate(() => {
      const { ctx } = quyca;
      ctx.paused = true;
      Object.assign(ctx.player, {
        x: 707729.8,
        z: 982491,
        yaw: Math.atan2(-1, -0.64),
        vehicle: 'motor',
        speed: 0,
      });
    });
  await comenzar();
  await page.waitForFunction(
    () => quyca.ctx.world.listo(707729.8, 982491) && quyca.ctx.world.listo(707760, 982510),
  );
  await page.evaluate(() => {
    const { ctx } = quyca;
    if (!ctx.world.enlaces.has('738273284:7077498:9825038')) throw Error('Enlace ausente');
    ctx.paused = false;
  });
  await page.keyboard.down('w');
  const tiempos = await page.evaluate(async () => {
    const a = [];
    let t = performance.now();
    for (let i = 0; i < 100; i++) {
      await new Promise(requestAnimationFrame);
      const fin = performance.now();
      a.push(fin - t);
      t = fin;
    }
    a.sort((a, b) => a - b);
    return { p50: a[49], p95: a[94], max: a[99] };
  });
  console.log('Pausas (ms)', tiempos);
  await comenzar();
  const memoriaMB = [];
  let cruces = 0;
  for (let tramo = 0; tramo < 3; tramo++) {
    const datos = await page.evaluate(() => {
      const { ctx, step } = quyca,
        { player: p, world: w } = ctx;
      let cruces = 0,
        salto = 0;
      ctx.paused = false;
      for (let k = 0; k < 6000; k++) {
        if (p.x > 707784) p.yaw = Math.atan2(1, 0.64);
        if (p.x < 707715) p.yaw = Math.atan2(-1, -0.64);
        const x = p.x,
          y = w.height(p.x, p.z);
        step(0.1);
        if (!Number.isFinite(p.y) || !w.listo(p.x, p.z)) throw Error('Suelo ausente');
        if (x < 707749.76 !== p.x < 707749.76) {
          cruces++;
          salto = Math.max(salto, Math.abs(y - p.y));
          if (!ctx.drive.space.at(p.x, p.z)) throw Error('Vía ausente');
        }
      }
      ctx.paused = true;
      return { cruces, salto, x: p.x, z: p.z, bytes: w.bytes };
    });
    console.log(datos);
    cruces += datos.cruces;
    assert.ok(datos.salto < 1.5);
    memoriaMB.push((await memoria()) / 1e6);
  }
  await page.keyboard.up('w');
  console.log({ cruces, memoriaMB });
  assert.ok(cruces > 30);
  assert.ok(Math.max(...memoriaMB) < 250 && memoriaMB.at(-1) - memoriaMB[0] < 15);
  await page.evaluate(() => Object.assign(quyca.ctx.player, { x: 699908, z: 985427, speed: 0 }));
  await page.waitForFunction(() => quyca.ctx.world.tiles.size === 1 && quyca.ctx.world.listo(699908, 985427));
  // Recorrido adicional de carga y descarte, no una ruta vial: barrer los bloques
  // desde el casco urbano hasta la tesela oriental y volver por la misma línea.
  const barrido = await page.evaluate(async () => {
    const { ctx, gestor } = quyca,
      { world: w, player: p } = ctx;
    let max = 0,
      anclas = new Set(),
      vistos = new Set();
    for (let i = 0; i <= 180; i++) {
      const s = (90 - Math.abs(i - 90)) / 90;
      const x = 699908 + 9000 * s,
        z = 985427 - 2923.2 * s;
      p.speed = 10;
      p.yaw = i < 90 ? -1.26 : 1.88;
      for (let intento = 0; !w.listo(x, z); intento++) {
        if (intento > 180) throw Error('Bloque sin preparar');
        await new Promise(requestAnimationFrame);
      }
      p.x = x;
      p.z = z;
      p.y = w.height(x, z);
      gestor.actualizar();
      if (!Number.isFinite(p.y)) throw Error('Relieve ausente');
      for (const b of w.blocks.values()) if (b.datos) vistos.add(b.key);
      anclas.add(ctx.origen.x);
      max = Math.max(max, w.blocks.size);
      await new Promise(requestAnimationFrame);
    }
    return { max, anclas: anclas.size, vistos: vistos.size, tiles: w.tiles.size };
  });
  console.log('Barrido', barrido);
  assert.ok(barrido.max < 60 && barrido.anclas > 14 && barrido.vistos > 25 && barrido.tiles === 1);
  await page.goto(page.url().split('?')[0] + '?test');
  await page.waitForFunction(() => window.quyca?.frames > 3);
  assert.deepEqual(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((e) => /teselas\/|\.tesela|indice\.json/.test(e.name))
        .map((e) => e.name),
    ),
    [],
  );
  assert.deepEqual(errors, []);
} finally {
  await close();
}
