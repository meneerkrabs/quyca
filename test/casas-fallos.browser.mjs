import assert from 'node:assert/strict';
import { open } from './browser.mjs';

// Un worker de edificios que no contesta se sustituye; el juego no se queda cargando.
const { page, errors, close } = await open({ query: 'test&kwaliteit=laag' });
try {
  const url = page.url();
  await page.addInitScript(() => {
    const Real = Worker, later = setTimeout;
    let n = 0;
    window.setTimeout = (f, ms, ...a) => later(f, ms === 20000 ? 200 : ms, ...a);
    window.Worker = class extends Real {
      constructor(u, o) { super(u, o); this.houses = String(u) === document.querySelector('meta[name=bouw]').content; if (this.houses) this.turn = ++n; }
      postMessage(m, t) {
        if (this.houses && this.turn === 1 && !window.sinFallo) return;
        if (this.houses && window.cuelga && typeof m === 'number') return;
        super.postMessage(m, t);
      }
    };
  });
  await page.goto(url);
  await page.waitForFunction(() => window.quyca?.modules.buildings, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const { ctx, modules, errors } = quyca, casas = modules.buildings;
    ctx.renderer.setAnimationLoop(null);
    window.cuelga = true;
    for (let i = 0; i < 5; i++) casas.update(.05);
    Object.assign(ctx.player, { x: 1894, z: -4758 });
    for (let i = 0; i < 500; i++) casas.update(.05);
    return { errors, pending: casas.pending, lejos: ctx.scene.children.filter(m => m.name === 'casas-lejos' && m.visible).length };
  });
  assert.deepEqual(r.errors, []);
  assert.equal(r.pending, false, 'un barrio colgado no bloquea para siempre');
  assert.ok(r.lejos > 0, 'las casas lejanas siguen visibles');
  // Un enlace antiguo que cae sobre una reja deja al jugador en un sitio libre.
  await page.addInitScript(() => { window.sinFallo = true; });
  const vallas = await page.evaluate(() => quyca.modules.buildings.fences.slice(0, 400).filter((_, i) => i % 80 === 0).map(f => {
    const [a, b] = [f.ring[0], f.ring[1]]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }));
  assert.ok(vallas.length >= 3);
  for (const [x, z] of vallas.slice(0, 3)) {
    await page.goto(url);
    await page.waitForFunction(() => window.quyca?.modules.buildings, null, { timeout: 60000 });
    const libre = await page.evaluate(([x, z]) => {
      const { ctx, modules } = quyca;
      Object.assign(ctx.player, { x, z, mode: 'voet', vehicle: 'voet' });
      const antes = ctx.drive.space.free(ctx.player);
      modules.buildings.release();
      return { antes, despues: ctx.drive.space.free(ctx.player) };
    }, [x, z]);
    assert.deepEqual(libre, { antes: false, despues: true });
  }
  assert.deepEqual(errors, []);
} finally { await close(); }
