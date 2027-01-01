import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
// Local de baile ficticio en Spratt Bight: cuatro casillas con teclado, táctil y mando, pulso
// visible, calibración, pareja solo después de un sí y parar enseguida.
await mkdir('dist/schermen', { recursive: true });
const KEYS = ['d', 'f', 'j', 'k'];
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ query: 'test&net=1&kwaliteit=laag', mobile });
  try {
    const tag = mobile ? 'mobiel' : 'desktop';
    // Con renderizado por software el primer cuadro puede tardar más que la espera fija.
    const renderizado = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const encuadre = async () => {
      const vista = await page.evaluate(() => {
        const { ctx: { camera, player, drive }, modules: { baile } } = quyca;
        const { x, z } = baile.spot;
        const altura = drive.space.ground(x, z) + 0.14;
        const proyectar = y => (1 - camera.position.clone().set(player.x, altura + y, player.z).project(camera).y) * innerHeight / 2;
        return {
          cabeza: proyectar(1.9), pies: proyectar(0), barra: document.querySelector('.baile-info').getBoundingClientRect().bottom,
          notas: document.querySelector('.baile-lanes').getBoundingClientRect().top,
          arena: drive.space.ground(x, z + 2.1) - altura,
          aviso: !!document.querySelector('.game-toast').offsetHeight,
        };
      });
      assert.ok(vista.cabeza > vista.barra && vista.pies < vista.notas + 28 && vista.arena <= 0 && !vista.aviso, JSON.stringify(vista));
    };
    const state = () => page.evaluate(() => quyca.modules.baile.state());
    const click = (text, index) =>
      page.evaluate(
        ({ text, index }) => {
          const b = [...document.querySelectorAll('.baile-panel button')];
          (index === undefined ? b.find((x) => x.textContent.includes(text)) : b[index]).click();
        },
        { text, index },
      );
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle', { vehicle: 'voet' });
      ctx.bus.emit('teleport', { x: modules.baile.spot.x, z: modules.baile.spot.z + 16, yaw: 0 });
    });
    await page.waitForTimeout(700);
    await page.evaluate(() => { const { ctx, step } = quyca; for (let i = 0; i < 30; i++) step(1 / 60); ctx.renderer.render(ctx.scene, ctx.camera); });
    await page.screenshot({ path: `dist/schermen/baile-${tag}-local.png` });
    assert.ok(await page.evaluate(() => !quyca.modules.baile.near()));
    await page.evaluate(() => { const { ctx, modules } = quyca; ctx.bus.emit('teleport', { x: modules.baile.spot.x, z: modules.baile.spot.z + 7, yaw: 0 }); });
    await page.waitForTimeout(400);
    await renderizado();
    assert.ok(await page.evaluate(() => quyca.modules.baile.near()), 'cerca de la tarima, a pie');
    assert.equal(await page.evaluate(() => document.querySelector('.game-context').textContent), mobile ? 'Bailar' : 'Bailar · F');
    if (mobile) await page.locator('.game-context').click();
    else await page.keyboard.press('f');
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => !document.querySelector('.baile-panel').hidden && quyca.ctx.paused));
    await page.screenshot({ path: `dist/schermen/baile-${tag}-menu.png` });
    // Calibración: ocho pulsaciones con el pulso.
    await click('Calibrar');
    await page.waitForTimeout(300);
    assert.ok((await state())?.calibrating);
    // Ocho pulsaciones exactamente sobre el pulso, con el tiempo que fija la prueba: el reloj real
    // de una máquina lenta (CI) retrasa cada temporizador casi 200 ms y la medición no dice nada
    // sobre el juego. La medición con pulsaciones fuera de tiempo está en baile.test.mjs.
    for (let i = 0; i < 8; i++) await page.evaluate((t) => quyca.modules.baile.hit(1, t), i * 0.6);
    assert.equal((await state())?.taps, 8, 'ocho pulsaciones registradas');
    await page.locator('.baile-stop').click();
    await page.waitForTimeout(200);
    const offset = await page.evaluate(() => quyca.modules.baile.offset);
    assert.ok(Math.abs(offset) < 0.08, `retraso medido ${offset}`);
    assert.ok(!(await page.evaluate(() => document.querySelector('#hud').textContent)).includes('NaN'), 'el aviso del retraso medido es un número');
    assert.ok(await page.evaluate(() => !document.querySelector('.baile-panel').hidden));
    // Salsa en solitario con el teclado o la pantalla táctil.
    await click('Salsa');
    await page.waitForTimeout(100);
    await click('', 1);
    await page.waitForFunction(() => !!quyca.modules.baile.state());
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), 'baile');
    assert.ok(await page.evaluate(() => document.querySelector('.baile-stage').classList.contains('on') && document.querySelector('.drive-pad') && getComputedStyle(document.querySelector('.drive-pad')).visibility === 'hidden'));
    await page.waitForTimeout(1200);
    await renderizado();
    await page.screenshot({ path: `dist/schermen/baile-${tag}-salsa.png` });
    await encuadre();
    // Tres notas con teclado o con dedos, el resto por la misma función que usan las teclas.
    for (let i = 0; i < 3; i++) {
      // El reloj de la ronda lo adelanta la prueba hasta veinte milisegundos antes de la nota.
      await page.evaluate(() => { const s = quyca.modules.baile.state(); if (s?.next) quyca.modules.baile.avanzar(Math.max(0, s.next.t - s.now - 0.02)); });
      await page.waitForTimeout(50);
      const note = await state();
      assert.ok(note?.next, 'hay una nota a la vista');
      if (mobile) {
        const box = await page.locator(`.baile-pads button[data-lane="${note.next.lane}"]`).boundingBox();
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.8);
      } else await page.keyboard.press(KEYS[note.next.lane]);
    }
    const tres = await state();
    assert.equal(tres.count.perfect + tres.count.good + tres.count.ok, 3, 'tres notas con el teclado o el dedo, sin fallos');
    // Las demás notas las toca un acompañante dentro de la página contra el reloj de la prueba:
    // adelanta el reloj hasta cada nota y la toca. Nada depende de temporizadores reales, que en
    // una máquina lenta llegan tarde y dejan la nota marcada como fallo antes del golpe.
    await page.screenshot({ path: `dist/schermen/baile-${tag}-salsa2.png` });
    await page.evaluate(() => {
      const b = quyca.modules.baile;
      for (let i = 0; i < 200; i++) {
        const s = b.state();
        if (!s?.next) break;
        b.avanzar(Math.max(0, s.next.t - s.now));
        b.hit(s.next.lane);
      }
      b.avanzar(2);
    });
    await page.waitForFunction(() => !quyca.modules.baile.state() && !document.querySelector('.baile-panel').hidden, null, { timeout: 10000 });
    const summary = await page.evaluate(() => document.querySelector('.baile-panel').textContent);
    const pct = Number(summary.match(/(\d+)%/)?.[1]);
    assert.ok(pct >= 60 && pct <= 100, 'puntaje propio: ' + summary);
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), false);
    await page.screenshot({ path: `dist/schermen/baile-${tag}-resultado.png` });
    // En pareja con una persona ficticia del local; Esc para de inmediato.
    await click('Otro ritmo');
    await page.waitForTimeout(100);
    await click('Reggae');
    await page.waitForTimeout(100);
    await click('En pareja');
    await page.waitForTimeout(100);
    await click('Carolina');
    await page.waitForFunction(() => quyca.modules.baile.state()?.partner?.npc === 'Carolina', null, { timeout: 5000 });
    await page.waitForTimeout(1500);
    await renderizado();
    await page.screenshot({ path: `dist/schermen/baile-${tag}-pareja.png` });
    await encuadre();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), false);
    assert.ok(await page.evaluate(() => !document.querySelector('.baile-stage').classList.contains('on')));
    // Invitación de otra persona: solo se baila después de un sí, y arranca cuando la otra persona
    // confirma esa invitación.
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.peers.set('luz', { x: modules.baile.spot.x + 30, y: 0, z: modules.baile.spot.z + 30, yaw: 0, speed: 0, mode: 'voet', vehicle: 'voet', name: 'Luz', color: '#7fd' });
      ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:ask', data: { kind: 'cumbia', to: 'ik', group: false, id: 'inv1' } });
    });
    await page.waitForTimeout(200);
    assert.ok(await page.evaluate(() => /Luz te invita a bailar Cumbia/.test(document.querySelector('.baile-panel').textContent)));
    await page.screenshot({ path: `dist/schermen/baile-${tag}-invitacion.png` });
    await click('Sí');
    await page.waitForTimeout(150);
    // Tras el sí todavía no baila: espera la confirmación, y la de otra invitación no vale.
    assert.equal(await page.evaluate(() => quyca.modules.baile.state()), null, 'tras el sí espera la confirmación');
    assert.ok(await page.evaluate(() => /Esperando a Luz/.test(document.querySelector('.baile-panel').textContent)));
    await page.evaluate(() => quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:start', data: { kind: 'cumbia', to: 'ik', id: 'otra' } }));
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => quyca.modules.baile.state()), null, 'una confirmación de otra invitación no arranca');
    await page.evaluate(() => quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:start', data: { kind: 'cumbia', to: 'ik', id: 'inv1' } }));
    await page.waitForFunction(() => !!quyca.modules.baile.state());
    assert.equal((await state()).how, 'pareja');
    await page.waitForTimeout(1200);
    await page.evaluate(() => { const { ctx, modules } = quyca; const s = modules.baile.spot; Object.assign(ctx.peers.get('luz'), { mode: 'baile', x: s.x, z: s.z, y: ctx.drive.space.ground(s.x, s.z) }); });
    await page.waitForTimeout(300);
    // La vista de red solo se dibuja con una sesión abierta; aquí la llama la prueba, para que la
    // captura enseñe también a la pareja.
    await page.evaluate(() => quyca.modules.net.draw());
    // La cámara de la pareja mira de lado, a la altura del público; antes caía al suelo cuando la
    // pareja quedaba en el mismo punto que quien la invitó.
    await renderizado();
    const cam = await page.evaluate(() => { const { ctx, modules } = quyca; const c = ctx.camera, s = modules.baile.spot; return { d: +Math.hypot(c.position.x - s.x, c.position.z - s.z).toFixed(2), y: +(c.position.y - ctx.drive.space.ground(s.x, s.z)).toFixed(2), dx: +(ctx.player.x - s.x).toFixed(2) }; });
    assert.ok(cam.d >= 3.5 && cam.y > 0.5 && cam.y < 1.5 && cam.dx < -1, 'cámara de pareja al lado y a la altura del público: ' + JSON.stringify(cam));
    await page.screenshot({ path: `dist/schermen/baile-${tag}-invitada.png` });
    // La otra persona para: se acaba para las dos.
    await page.evaluate(() => quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:stop', data: {} }));
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => quyca.modules.baile.state()), null);
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), false);
    // Quien se va de la sala sin mensaje de parada no deja a su pareja bailando sola.
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      Object.assign(ctx.peers.get('luz'), { mode: 'baile', x: modules.baile.spot.x, z: modules.baile.spot.z, y: ctx.player.y });
      modules.baile.start('cumbia', 'pareja', { peer: 'luz' });
    });
    await page.waitForTimeout(300);
    assert.equal((await state())?.partner?.peer, 'luz');
    await page.evaluate(() => { quyca.ctx.peers.delete('luz'); quyca.step(0); });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => quyca.modules.baile.state()), null, 'sin la pareja se acaba la ronda');
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), false);
    assert.ok((await page.evaluate(() => document.querySelector('#hud').textContent)).includes('Luz dejó de bailar'));
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.peers.set('luz', { x: modules.baile.spot.x + 30, y: 0, z: modules.baile.spot.z + 30, yaw: 0, speed: 0, mode: 'voet', vehicle: 'voet', name: 'Luz', color: '#7fd' });
    });
    // En grupo: quien dice que sí se suma al corro.
    await page.evaluate(() => { const { ctx, modules } = quyca; ctx.peers.get('luz').mode = 'voet'; ctx.net.send = (type, data) => { if (type === 'dance:ask') window.inv = data; }; modules.baile.open(); });
    await page.waitForTimeout(100);
    await click('Vallenato');
    await page.waitForTimeout(100);
    await click('En grupo');
    assert.equal(await state(), null, 'el grupo espera');
    const responder = datos => page.evaluate(datos => {
      const data = { ...window.inv, to: 'ik', ...datos };
      quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:yes', data });
    }, datos);
    for (const mal of [{ id: undefined }, { id: 'otra' }, { kind: 'salsa' }, { to: 'otro' }]) {
      await responder(mal);
      assert.equal(await state(), null, 'no vale una respuesta ajena');
    }
    await responder({});
    await page.waitForFunction(() => !!quyca.modules.baile.state());
    assert.deepEqual((await state()).group, ['luz']);
    // Un sí de otro ritmo, o de alguien que no aceptó esta invitación, no se suma al corro.
    await page.evaluate(() => quyca.ctx.bus.emit('net:msg', { from: 'otro', type: 'dance:yes', data: { kind: 'salsa', to: 'ik', group: true } }));
    await page.waitForTimeout(100);
    assert.deepEqual((await state()).group, ['luz'], 'un sí de otro ritmo no entra al corro');
    await page.waitForTimeout(1500);
    await renderizado();
    await page.screenshot({ path: `dist/schermen/baile-${tag}-grupo.png` });
    await encuadre();
    // Presupuesto del teléfono con el corro lleno.
    if (mobile) {
      const m = await page.evaluate(() => {
        const { ctx } = quyca;
        ctx.renderer.render(ctx.scene, ctx.camera);
        return { calls: ctx.renderer.info.render.calls, tris: ctx.renderer.info.render.triangles };
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      await cdp.detach();
      m.bytes = heap.usedSize + heap.backingStorageSize;
      console.log(`presupuesto del teléfono con el corro: ${JSON.stringify(m)}`);
      assert.ok(m.calls <= 120 && m.tris <= 600000 && m.bytes <= 250e6, `presupuesto del teléfono con el corro: ${JSON.stringify(m)}`);
    }
    await page.locator('.baile-stop').click();
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => quyca.modules.baile.state()), null);
    // Un espectador que no baila ve a quien baila: la vista de red lo dibuja con el paso del ritmo.
    // La jugadora se pone delante de la tarima, algo a la izquierda, y quien baila al borde delantero.
    // En el teléfono el campo es estrecho: algo más lejos y más cerca del centro, para que la etiqueta quepa.
    const spot = await page.evaluate(() => ({ ...quyca.modules.baile.spot }));
    const mira = mobile ? { x: -1, z: 7, luz: -0.3, luzZ: 2.8 } : { x: -1.5, z: 5, luz: 0.3, luzZ: 2.5 };
    await page.evaluate((m) => { const { ctx, modules } = quyca; ctx.bus.emit('teleport', { x: modules.baile.spot.x + m.x, z: modules.baile.spot.z + m.z, yaw: 0 }); }, mira);
    await page.waitForTimeout(500);
    await page.evaluate((m) => {
      const { ctx, modules } = quyca;
      Object.assign(ctx.peers.get('luz'), { mode: 'baile', x: modules.baile.spot.x + m.luz, z: modules.baile.spot.z + m.luzZ, y: ctx.drive.space.ground(modules.baile.spot.x, modules.baile.spot.z), speed: 0 });
      ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:start', data: { kind: 'salsa' } });
    }, mira);
    // La vista de red solo se dibuja con una sesión abierta; aquí la llama la prueba.
    await page.evaluate(() => { for (let i = 0; i < 5; i++) quyca.step(1 / 60); quyca.modules.net.draw(); });
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => quyca.modules.baile.peerStep('luz')), { clip: 'salsa', tempo: 1.5 });
    const donde = await page.evaluate(() => {
      const s = quyca.ctx.scene.children.find((o) => o.userData?.tint && o.userData.look !== undefined);
      return s && { x: s.position.x, z: s.position.z };
    });
    assert.ok(donde && Math.abs(donde.x - (spot.x + mira.luz)) < 0.01 && Math.abs(donde.z - (spot.z + mira.luzZ)) < 0.01, 'la vista de red rotula a quien baila donde está: ' + JSON.stringify(donde));
    // La etiqueta entera cabe en la pantalla, también en el teléfono.
    const etiqueta = await page.evaluate(() => {
      const { ctx } = quyca, c = ctx.camera;
      const s = ctx.scene.children.find((o) => o.userData?.tint && o.userData.look !== undefined);
      const d = c.position.distanceTo(s.position), medio = s.scale.x / 2 / (d * Math.tan((c.fov * Math.PI) / 360) * c.aspect);
      return { centro: +s.position.clone().project(c).x.toFixed(2), medio: +medio.toFixed(2) };
    });
    assert.ok(Math.abs(etiqueta.centro) + etiqueta.medio < 1, 'la etiqueta de quien baila cabe en la pantalla: ' + JSON.stringify(etiqueta));
    // Su figura también: el lote de gente de la vista de red tiene una figura más con ella que sin ella.
    const cuenta = await page.evaluate(() => {
      const { ctx, modules } = quyca;
      const n = () => { let k = 0; ctx.scene.traverse((o) => { if (o.isInstancedMesh && o.name === 'people') k += o.count; }); return k; };
      const luz = ctx.peers.get('luz');
      modules.net.draw();
      const con = n();
      ctx.peers.delete('luz');
      modules.net.draw();
      const sin = n();
      ctx.peers.set('luz', luz);
      modules.net.draw();
      return { con, sin };
    });
    assert.ok(cuenta.con > cuenta.sin, 'la vista de red dibuja a quien baila: ' + JSON.stringify(cuenta));
    await page.screenshot({ path: `dist/schermen/baile-${tag}-espectador.png` });
    // Al parar vuelve a caminar y se olvida su paso.
    await page.evaluate(() => quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'dance:stop', data: {} }));
    assert.equal(await page.evaluate(() => quyca.modules.baile.peerStep('luz')), null);
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
  } finally { await close(); }
}