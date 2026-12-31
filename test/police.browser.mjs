import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

// Control de policía, casco y papeles (issue 16): señal, multa por correo, alto y advertencia,
// multa en el puesto, casco comprado y saludo, caída sin casco con clínica y tropiezo con casco.
await mkdir('dist/schermen', { recursive: true });
const notify = (page) => page.locator('.game-toast output').textContent();
for (const mobile of [false, true]) {
  const name = mobile ? 'mobiel' : 'desktop';
  if (process.argv[2] && process.argv[2] !== name) continue;
  const { page, errors, close } = await open({ query: 'test&kwaliteit=laag', mobile });
  try {
    const tick = (n) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) quyca.step(1 / 60);
      }, n);
    const shot = (label) => page.screenshot({ path: `dist/schermen/police-${name}-${label}.png` });
    const click = (label) =>
      page.evaluate((label) => {
        const el = [...document.querySelectorAll('.game-panel button')].find((e) => e.textContent.startsWith(label));
        if (!el || el.disabled) throw Error(label + ' : ' + document.body.innerText);
        el.click();
      }, label);
    const paper = () =>
      page.evaluate(() => {
        const el = document.querySelector('.police-panel button:not([hidden])');
        if (!el) throw Error('sin panel : ' + document.body.innerText);
        el.click();
      });
    const panel = () =>
      page.evaluate(() => {
        const card = document.querySelector('.police-panel');
        return { visible: !!card && !card.hidden, text: card?.innerText ?? '', phase: quyca.ctx.police.state().phase };
      });
    // Recorre la vía desde `from` metros antes del puesto hasta `to` después, a 12 m/s por la polilínea.
    const ride = (from, to, { stop = false, speed = 12 } = {}) =>
      page.evaluate(
        ({ from, to, stop, speed }) => {
          const { ctx, step } = quyca, cp = ctx.police.checkpoint, line = cp.road.line, p = ctx.player;
          let best = { d2: Infinity };
          for (let i = 1; i < line.length; i++) {
            const [a, b] = [line[i - 1], line[i]];
            const u = b[0] - a[0], v = b[1] - a[1];
            const t = Math.max(0, Math.min(1, ((cp.x - a[0]) * u + (cp.z - a[1]) * v) / (u * u + v * v)));
            const d2 = (cp.x - a[0] - t * u) ** 2 + (cp.z - a[1] - t * v) ** 2;
            if (d2 < best.d2) best = { d2, i, t };
          }
          // Puntos cada 0,2 m desde el inicio de la polilínea hasta el final; el puesto está en índice 0.
          const points = [];
          let i = best.i, t = best.t;
          const yawOf = (k) => Math.atan2(line[k - 1][0] - line[k][0], line[k - 1][1] - line[k][1]);
          while (i < line.length && points.length < 1200) {
            points.push({ x: line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, z: line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t, yaw: yawOf(i) });
            const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
            t += 0.2 / len;
            if (t >= 1) { i++; t = 0; }
          }
          const behind = [];
          i = best.i; t = best.t;
          while (behind.length < 1200) {
            const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
            t -= 0.2 / len;
            if (t < 0) { i--; t = 1; }
            if (i < 1) break;
            behind.push({ x: line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, z: line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t, yaw: yawOf(i) });
          }
          const at = (s) => (s >= 0 ? points[Math.min(points.length - 1, Math.round(s / 0.2))] : behind[Math.min(behind.length - 1, Math.round(-s / 0.2))]);
          const phases = [];
          const steps = Math.round(((to - from) / speed) * 60);
          for (let k = 0; k <= steps; k++) {
            const s = from + (k / 60) * speed;
            if (!stop || s < -6) Object.assign(p, { ...at(s), speed, steer: 0 });
            else p.speed = 0;
            // Un perro que persigue la moto puede tumbar al jugador: aquí solo se prueba el control.
            for (const [id, o] of ctx.dynamic) if (id.startsWith('life:') && Math.hypot(o.x - p.x, o.z - p.z) < 12) ctx.dynamic.delete(id);
            step(1 / 60);
            const phase = ctx.police.state().phase;
            if (phases.at(-1) !== phase) phases.push(phase);
            if (p.fall > 0) throw Error('valpartij tijdens de rit: ' + JSON.stringify(p));
          }
          return { phases, s: from + (steps / 60) * speed };
        },
        { from, to, stop, speed },
      );
    const money = () =>
      page.evaluate(() => {
        const g = quyca.modules.game, s = g.state;
        return { cash: g.balance, fines: s.fines, warnings: s.warnings, helmet: s.helmet, wear: s.wear, ride: s.ride };
      });
    await page.evaluate(() => {
      const { ctx } = quyca, cp = ctx.police.checkpoint;
      ctx.bus.emit('earn', { id: 'proeva', amount: 4000000, reason: 'Prueba' });
      ctx.bus.emit('vehicle', { vehicle: 'scooter' });
      ctx.bus.emit('teleport', { x: cp.x, z: cp.z, yaw: cp.yaw });
    });
    await tick(5);
    const base = await money();
    assert.equal(base.helmet, false);
    assert.equal(await page.evaluate(() => quyca.ctx.helmet), false);

    // 1. Pasa sin casco: el agente hace señas y, sin detenerse, la multa llega por correo.
    const first = await ride(-40, -22);
    assert.ok(first.phases.includes('signal'), JSON.stringify(first));
    assert.match(await notify(page), /Politiecontrole|Control de policía/);
    await page.waitForTimeout(500);
    await shot('senal');
    assert.equal((await panel()).visible, false);
    const through = await ride(-22, 60);
    assert.ok(through.phases.includes('idle'));
    assert.match(await notify(page), /komt per post|llega por correo/);
    const fined = await money();
    assert.deepEqual([fined.fines, fined.warnings, fined.cash], [1, 0, base.cash - 180000]);
    const mailed = await panel();
    assert.ok(mailed.visible && mailed.text.includes('Multa: $180.000 · sin casco · llega por correo'), mailed.text);
    await shot('multa');
    await paper();
    assert.equal((await panel()).visible, false);

    // 2. Pasa otra vez y se detiene: panel en español, papeles, la primera vez una advertencia.
    await page.evaluate(() => (quyca.ctx.police.state().cooldown = 0));
    const second = await ride(-40, -14);
    assert.ok(second.phases.includes('signal'), JSON.stringify(second));
    await page.evaluate(() => quyca.modules.game.menu());
    assert.equal(await page.evaluate(() => quyca.ctx.paused), true);
    await tick(420);
    assert.equal(await page.evaluate(() => quyca.ctx.police.state().phase), 'signal');
    await click('×');
    assert.equal(await page.evaluate(() => quyca.ctx.paused), false);
    const stopped = await ride(-14, -6, { stop: true });
    assert.ok(stopped.phases.includes('talk'), JSON.stringify(stopped));
    const open = await panel();
    assert.ok(open.visible && /Control de policía/.test(open.text) && /Documento y casco, por favor\./.test(open.text), open.text);
    await page.waitForTimeout(500);
    await shot('papeles');
    await paper();
    const warned = await panel();
    assert.match(warned.text, /Advertencia\. Usa el casco\./);
    await shot('advertencia');
    await paper();
    assert.equal((await panel()).visible, false);
    assert.deepEqual(await money(), { ...fined, warnings: 1 });

    // 3. La segunda vez sin casco es multa en el puesto.
    await page.evaluate(() => (quyca.ctx.police.state().cooldown = 0));
    assert.deepEqual((await ride(-40, -14)).phases.includes('signal'), true);
    assert.ok((await ride(-14, -6, { stop: true })).phases.includes('talk'));
    await paper();
    assert.match((await panel()).text, /Multa por no llevar casco: \$180\.000/);
    await shot('multa-puesto');
    await paper();
    const twice = await money();
    assert.deepEqual([twice.fines, twice.warnings, twice.cash], [2, 1, fined.cash - 180000]);

    // 4. Compra escúter y casco en el taller; el menú y los ajustes muestran el casco.
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.bus.emit('teleport', { x: 1792, z: -4550, yaw: 0 });
      for (let i = 0; i < 5; i++) quyca.step(1 / 60);
      modules.game.menu();
    });
    await click('Taller Brisa');
    await click('Escúter');
    assert.equal((await money()).ride, 'scooter');
    await page.evaluate(() => quyca.modules.game.menu());
    await click('Taller Brisa');
    await click('Casco · $120.000');
    const bought = await money();
    assert.deepEqual([bought.helmet, bought.wear, bought.cash], [true, true, twice.cash - 3143300 - 120000]);
    assert.equal(await page.evaluate(() => quyca.ctx.helmet), true);
    await page.evaluate(() => quyca.modules.game.menu());
    assert.match(await page.locator('.game-panel').innerText(), /Helm: op|Casco: puesto/);
    await click('Instellingen');
    await click('Helm: op');
    assert.equal((await money()).wear, false);
    assert.equal(await page.evaluate(() => quyca.ctx.helmet), false);
    await click('Helm: opgeborgen');
    assert.equal(await page.evaluate(() => quyca.ctx.helmet), true);
    await click('×');
    assert.equal(await page.evaluate(() => quyca.ctx.paused), false);

    // 5. Con casco no hay señal; parado cerca del agente, saludo amistoso.
    await page.evaluate(() => (quyca.ctx.police.state().cooldown = 0));
    const helmet = await ride(-40, -4, { stop: true });
    assert.deepEqual(helmet.phases, ['idle']);
    await page.evaluate(() => {
      const { ctx, step } = quyca, p = ctx.player;
      // Parado (sin rodar por la pendiente) un momento junto al agente.
      for (let i = 0; i < 120; i++) {
        p.speed = 0;
        step(1 / 60);
      }
    });
    assert.equal((await panel()).phase, 'result');
    assert.match((await panel()).text, /Todo en orden\. Buen viaje\./);
    await page.waitForTimeout(500);
    await shot('buen-viaje');
    await paper();
    assert.equal((await panel()).visible, false);
    assert.deepEqual(await money(), bought);

    // 6. Choque fuerte sin casco: caída de 2,5 s y clínica; con casco solo un tropiezo sin coste.
    const crash = (wear) =>
      page.evaluate((wear) => {
        const { ctx, step } = quyca, p = ctx.player, g = quyca.modules.game, T = ctx.THREE;
        g.state.wear = wear;
        ctx.bus.emit('teleport', { x: 1792, z: -4550, yaw: 0 });
        for (let i = 0; i < 5; i++) step(1 / 60);
        const origin = { x: p.x, z: p.z };
        const buildings = [...ctx.world.buildings].sort((a, b) => Math.hypot(a.ring[0][0] - origin.x, a.ring[0][1] - origin.z) - Math.hypot(b.ring[0][0] - origin.x, b.ring[0][1] - origin.z));
        for (const b of buildings.slice(0, 400)) {
          const ring = b.ring;
          const c = ring.reduce((a, v) => [a[0] + v[0] / ring.length, a[1] + v[1] / ring.length], [0, 0]);
          for (let i = 1; i < ring.length; i += Math.max(1, Math.floor(ring.length / 4))) {
            const [a, v] = [ring[i - 1], ring[i]];
            const len = Math.hypot(v[0] - a[0], v[1] - a[1]) || 1;
            const nx = (v[1] - a[1]) / len, nz = -(v[0] - a[0]) / len;
            const mx = (a[0] + v[0]) / 2, mz = (a[1] + v[1]) / 2;
            const side = (mx - c[0]) * nx + (mz - c[1]) * nz > 0 ? 1 : -1;
            // Doce metros fuera del muro, mirándolo, a 12 m/s en escúter.
            const x = mx + nx * side * 12, z = mz + nz * side * 12;
            if (!ctx.drive.space.dry({ x, z, yaw: 0, vehicle: 'scooter' })) continue;
            const yaw = Math.atan2(-(mx - x), -(mz - z));
            ctx.bus.emit('teleport', { x, z, yaw });
            if (Math.hypot(p.x - x, p.z - z) > 3) continue;
            Object.assign(p, { speed: 12, fall: 0 });
            let fell = 0;
            for (let k = 0; k < 90 && !fell; k++) {
              step(1 / 60);
              if (p.fall > 0) fell = p.fall;
              if (Math.abs(p.speed) < 2 && !fell) break;
            }
            if (!fell) continue;
            return { fell, spot: { x, z, yaw }, speed: p.speed };
          }
        }
        throw Error('geen muur gevonden');
      }, wear);
    const before = await money();
    const hard = await crash(false);
    assert.ok(hard.fell > 2 && hard.fell <= 2.5, JSON.stringify(hard));
    await page.waitForTimeout(400);
    await shot('caida');
    await tick(180);
    assert.equal(await page.evaluate(() => quyca.ctx.player.fall), 0);
    assert.match(await notify(page), /Kliniek|Clínica/);
    const clinic = await money();
    assert.equal(clinic.cash, before.cash - 45000);
    const soft = await crash(true);
    assert.ok(soft.fell > 0.5 && soft.fell <= 0.8, JSON.stringify(soft));
    await tick(90);
    assert.equal((await money()).cash, clinic.cash);
    assert.equal(await page.evaluate(() => quyca.ctx.player.fall), 0);

    // 7. Presupuesto móvil con el agente a la vista y sin errores.
    await page.evaluate(() => {
      const { ctx } = quyca, cp = quyca.ctx.police.checkpoint;
      ctx.bus.emit('teleport', { x: cp.x + Math.sin(cp.yaw) * 12, z: cp.z + Math.cos(cp.yaw) * 12, yaw: cp.yaw });
      for (let i = 0; i < 5; i++) quyca.step(1 / 60);
    });
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => quyca.info);
    if (mobile) assert.ok(info.calls <= 120 && info.triangles <= 710385, JSON.stringify(info));
    await shot('puesto');
    // El puesto es una sola malla: como mucho dos llamadas más, y nada más allá de 150 m.
    const post = await page.evaluate(() => {
      const { ctx, step } = quyca, cp = ctx.police.checkpoint, mesh = ctx.scene.getObjectByName('police:stand');
      const near = mesh.visible;
      ctx.bus.emit('teleport', { x: 1792, z: -4550, yaw: 0 });
      for (let i = 0; i < 120; i++) step(1 / 60);
      const far = Math.hypot(ctx.camera.position.x - cp.x, ctx.camera.position.z - cp.z);
      return { near, far, hidden: !mesh.visible };
    });
    assert.ok(post.near && post.far > 150 && post.hidden, JSON.stringify(post));
    // Foto de cerca: conos, barrera y agente desde quien llega.
    await page.evaluate(() => {
      const { ctx, step } = quyca, cp = ctx.police.checkpoint;
      ctx.police.state().cooldown = 60;
      ctx.bus.emit('vehicle', { vehicle: 'voet' });
      // Desde el asfalto, mirando un poco a la izquierda del agente para que el jugador no lo tape.
      const x = cp.x + Math.sin(cp.yaw) * 6, z = cp.z + Math.cos(cp.yaw) * 6;
      const narrow = innerWidth < innerHeight;
      const yaw = Math.atan2(x - cp.officer.x, z - cp.officer.z) + (narrow ? 0.14 : 0.24);
      ctx.bus.emit('teleport', { x, z, yaw });
      for (let i = 0; i < 120; i++) step(1 / 60);
    });
    await page.waitForTimeout(600);
    await shot('control');
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
    console.log({ mobile, info, base: base.cash, fined: fined.cash, twice: twice.cash, clinic: clinic.cash });
  } finally {
    await close();
  }
}
