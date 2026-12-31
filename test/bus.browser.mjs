import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
// Subir en una parada, caminar y sentarse durante el viaje, bajar en la siguiente, y ver a otro jugador en el mismo bus.
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ query: 'test&net=1&kwaliteit=laag', mobile });
  try {
    const key = (type, code) => page.evaluate(({ type, code }) => dispatchEvent(new KeyboardEvent(type, { code })), { type, code });
    const tick = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) quyca.step(1 / 60); }, n);
    const pose = () => page.evaluate(() => ({ ...quyca.ctx.player }));
    // Een echte render vóór elke captura, met de speler naar de bus gedraaid zodat de camera de bus toont.
    const shot = (name) =>
      page.evaluate(() => {
        const { ctx, step, modules } = quyca;
        if (modules.bus.riding) step(3);
        else {
          const bus = [...ctx.dynamic.values()].find((a) => a.kind === 'bus');
          if (bus) ctx.player.yaw = Math.atan2(-(bus.x - ctx.player.x), -(bus.z - ctx.player.z));
          for (let i = 0; i < 40; i++) step(1 / 60);
        }
        ctx.renderer.render(ctx.scene, ctx.camera);
      }, ) && page.waitForTimeout(100).then(() => page.screenshot({ path: `dist/schermen/bus-${mobile ? 'mobiel' : 'desktop'}-${name}.png` }));
    // Espera a que el bus pare en una parada y pon al jugador junto a la puerta.
    const ready = await page.evaluate(() => {
      const { ctx, step, modules } = quyca;
      ctx.renderer.setAnimationLoop(null);
      // Junto a la primera parada de la vía, fuera del carril.
      const stop = ctx.life.line.served[1].find((s) => !s.estimated) ?? ctx.life.line.served[1][0];
      ctx.bus.emit('teleport', { x: stop.x, z: stop.z, yaw: 0 });
      step(5);
      let bus, waited = 0;
      while (!(bus = [...ctx.dynamic.values()].find((a) => a.kind === 'bus' && a.dwell > 0)) && waited++ < 9000) step(1 / 60);
      if (!bus) return { fail: 'el bus no paró', buses: ctx.life.near(ctx.player.x, ctx.player.z, 1e6, 'bus').length, served: ctx.life.line.served[1].length };
      const d = modules.bus.door(bus);
      Object.assign(ctx.player, { busy: false, mode: 'voet', vehicle: 'voet' });
      ctx.bus.emit('teleport', { x: d.x - bus.dz * 1.5, z: d.z + bus.dx * 1.5, yaw: 0 });
      step(2);
      return { door: d, canBoard: modules.bus.canBoard(), stop: bus.stop?.id, estimated: bus.stop?.estimated ?? false, player: { x: ctx.player.x, z: ctx.player.z } };
    });
    console.log(mobile ? 'mobiel' : 'desktop', ready);
    assert.ok(!ready.fail, JSON.stringify(ready));
    assert.ok(ready.canBoard, 'se puede subir junto a la puerta con las puertas abiertas');
    // Cada parada de la vía tiene su letrero PARADA, con el letrero mirando a la calzada.
    const signs = await page.evaluate(() => {
      const { ctx, modules } = quyca;
      const all = modules.props.items.filter((i) => i.kind === 'signparada');
      const stop = ctx.life.line.served[1].find((s) => !s.estimated) ?? ctx.life.line.served[1][0];
      const near = all.reduce((best, i) => Math.min(best, Math.hypot(i.x - stop.x, i.z - stop.z)), 1e9);
      return { total: all.length, near };
    });
    assert.ok(signs.total >= 10, `letreros PARADA: ${signs.total}`);
    assert.ok(signs.near < 8, `letrero PARADA a ${signs.near.toFixed(1)} m de la parada`);
    await tick(2);
    await shot('parada');
    // Sube con F, como en el juego.
    await key('keydown', 'KeyF');
    await key('keyup', 'KeyF');
    await tick(3);
    let p = await pose();
    assert.equal(p.busy, 'bus');
    assert.equal(p.vehicle, 'bus');
    assert.ok(await page.evaluate(() => quyca.ctx.scene.getObjectByName('bus:interior').visible), 'el interior del bus se ve al subir');
    // Camina hacia el pasillo y al lado de un asiento.
    const before = await page.evaluate(() => quyca.modules.bus.state().local);
    await key('keydown', 'KeyA');
    await tick(40);
    await key('keyup', 'KeyA');
    await key('keydown', 'KeyS');
    await tick(8);
    await key('keyup', 'KeyS');
    await tick(2);
    const after = await page.evaluate(() => quyca.modules.bus.state().local);
    console.log('local', before, after);
    assert.ok(after.x > before.x + 0.2, 'caminó hacia el pasillo');
    // Se sienta con F.
    await key('keydown', 'KeyF');
    await key('keyup', 'KeyF');
    await tick(3);
    const seated = await page.evaluate(() => quyca.modules.bus.state());
    assert.ok(seated.seat, 'sentado en un asiento');
    assert.ok(seated.seat.x > 0 && Math.abs(seated.local.z - seated.seat.z) < 1e-6);
    await shot('sentado');
    // La vista empieza hacia la ventanilla de su lado, no hacia la nuca del conductor.
    const view = await page.evaluate(() => {
      const { ctx, modules } = quyca,
        s = modules.bus.state(),
        b = ctx.dynamic.get(s.id),
        e = ctx.camera.matrixWorld.elements,
        n = Math.hypot(e[8], e[10]);
      return { side: (-e[8] * b.dz + e[10] * b.dx) / n, front: (-e[8] * b.dx - e[10] * b.dz) / n, seat: Math.sign(s.seat.x) };
    });
    assert.ok(view.side * view.seat > 0.7 && view.front > 0.3, 'mira por la ventanilla ' + JSON.stringify(view));
    const gap = await page.evaluate(() => {
      const a = document.querySelector('.bus-ride').getBoundingClientRect(), b = document.querySelector('.game-toast').getBoundingClientRect();
      return b.height ? b.top - a.bottom : null;
    });
    assert.ok(gap === null || gap >= 4, `aviso separado del panel del bus: ${gap}`);
    // Mientras el bus arranca, E no deja bajar.
    const first = await page.evaluate(() => {
      const { ctx, step } = quyca;
      let n = 0;
      while (n++ < 1200) { step(1 / 60); if (Math.hypot(ctx.player.x, 0) && ctx.dynamic.get('life:v' + quyca.modules.bus.state().id.slice(6)).speed > 3) break; }
      return { n, speed: ctx.dynamic.get(quyca.modules.bus.state().id).speed };
    });
    assert.ok(first.speed > 3, 'el bus arrancó ' + JSON.stringify(first));
    await key('keydown', 'KeyE');
    await key('keyup', 'KeyE');
    await tick(2);
    assert.equal((await pose()).busy, 'bus', 'no baja en marcha');
    // Otro jugador en el mismo asiento del bus: visible por la vista de red.
    const peer = await page.evaluate(() => {
      const { ctx, modules } = quyca;
      const s = modules.bus.state();
      const bus = ctx.dynamic.get(s.id);
      const local = { x: -0.56, z: 0.57 };
      const x = bus.x + local.z * bus.dx + local.x * bus.dz, z = bus.z + local.z * bus.dz - local.x * bus.dx;
      const count = () => { modules.net.draw(); return ctx.scene.children.filter((o) => o.name === 'people' && o.visible && o.count).reduce((n, o) => n + o.count, 0); };
      const without = count();
      ctx.peers.set('luz', { x, y: ctx.player.y, z, yaw: s.pose.yaw, speed: 0, mode: 'buszit', vehicle: 'bus', name: 'Luz', color: '#7fd' });
      const mine = count();
      ctx.renderer.render(ctx.scene, ctx.camera);
      ctx.peers.clear();
      return { mine, without, x, z };
    });
    console.log('peer', peer);
    assert.ok(peer.mine > peer.without, 'el otro jugador se dibuja dentro del bus');
    // Sigue hasta la siguiente parada y baja.
    const arrived = await page.evaluate(() => {
      const { ctx, step, modules } = quyca;
      let n = 0;
      while (n++ < 24000) { step(1 / 60); const b = ctx.dynamic.get(modules.bus.state()?.id ?? ''); if (b?.dwell > 0 && b.speed < .1) break; }
      return { n, stop: modules.bus.state().pose.stop?.id, estimated: modules.bus.state().pose.stop?.estimated };
    });
    console.log('parada siguiente', arrived);
    assert.ok(arrived.n < 24000, 'el bus volvió a parar');
    await shot('parada-siguiente');
    await key('keydown', 'KeyE');
    await key('keyup', 'KeyE');
    await tick(3);
    p = await pose();
    assert.equal(p.busy, false);
    assert.equal(p.vehicle, 'voet');
    const bus = await page.evaluate((id) => { const b = quyca.ctx.dynamic.get(id); return { x: b.x, z: b.z }; }, seated.id);
    assert.ok(Math.hypot(p.x - bus.x, p.z - bus.z) < 6, 'baja junto al bus');
    assert.ok(await page.evaluate(() => !quyca.modules.bus.riding));
    await shot('bajado');
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
  } finally { await close(); }
}
