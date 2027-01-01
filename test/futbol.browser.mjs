import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
import { valid } from '../src/net/protocol.js';

// Fútbol playa en Spratt Bight: llegar a pie, jugar una ronda con teclado o palanca, marcar un gol,
// el marcador, el encuadre con números, el fin de la ronda, la red con otra persona y salir.
await mkdir('dist/schermen', { recursive: true });
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ query: 'test&net=1', mobile });
  try {
    const tag = mobile ? 'movil' : 'desktop';
    const state = () => page.evaluate(() => quyca.modules.futbol.state());
    const shot = (name) => page.screenshot({ path: `dist/schermen/futbol-${tag}-${name}.png` });
    // A pie, junto al letrero, mirando la cancha.
    const spot = await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle', { vehicle: 'voet' });
      const s = modules.futbol.spot;
      ctx.bus.emit('teleport', { x: s.x + s.vx * 12, z: s.z + s.vz * 12, yaw: 0 });
      if (s !== ctx.pitchSpot || s !== ctx.reserved[0] || ctx.trunks.some(t => Math.hypot(s.x-t.x,s.z-t.z)<15)) throw Error('reserva ocupada');
      for (let u = -10; u <= 10; u++) for (let v = -6; v <= 6; v++) {
        const x = s.x + s.ux*u + s.vx*v, z = s.z + s.uz*u + s.vz*v;
        if (ctx.drive.space.at(x,z)) throw Error('una vía cruza la cancha');
      }
      const pos = ctx.camera.position.clone();
      dispatchEvent(new Event('resize'));
      if (ctx.camera.position.distanceTo(pos) > .001) throw Error('la cámara se movió sin jugar');
      return s;
    });
    console.log(`cancha de fútbol: x ${spot.x}, z ${spot.z} (eje largo ${spot.ux.toFixed(3)}, ${spot.uz.toFixed(3)})`);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const { ctx, step } = quyca;
      for (let i = 0; i < 30; i++) step(1 / 60);
      ctx.renderer.render(ctx.scene, ctx.camera);
    });
    assert.ok(await page.evaluate(() => quyca.modules.futbol.near()), 'cerca de la cancha, a pie');
    assert.equal(await page.evaluate(() => document.querySelector('.game-context').textContent), mobile ? 'Jugar fútbol' : 'Jugar fútbol · F');
    await shot('cancha');
    if (mobile) await page.locator('.game-context').click();
    else await page.keyboard.press('f');
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => !document.querySelector('.futbol-panel').hidden && quyca.ctx.paused), 'el menú abre y pausa');
    await shot('menu');
    assert.ok(await page.evaluate(() => {
      const {ctx,modules} = quyca, f = modules.futbol;
      const original = ctx.player.x;
      ctx.player.x += 50;
      document.querySelector('.futbol-panel button:last-child').click();
      ctx.player.x = original;
      return !f.playing && !ctx.paused && f.open();
    }), 'Jugar vuelve a comprobar la distancia');
    await page.evaluate(() => [...document.querySelectorAll('.futbol-panel button')].find((b) => b.textContent === 'Jugar').click());
    await page.waitForTimeout(150);
    let s = await state();
    assert.ok(s.playing && s.busy === 'futbol' && s.mode === 'futbol' && s.leader, 'jugando y llevando el partido');
    assert.equal(await page.evaluate(() => quyca.ctx.paused), false);
    assert.ok(await page.evaluate(() => document.querySelector('.futbol-stage').classList.contains('on')));
    assert.match(await page.evaluate(() => document.querySelector('.futbol-info').textContent), /Amarillo 0 · 0 Azul/);
    assert.equal(await page.evaluate(() => document.querySelector('.futbol-stop').textContent), 'Parar');
    // Con el partido en marcha no hay otra acción contextual ni pad de conducir.
    await page.waitForFunction(() => document.querySelector('.game-context').hidden && getComputedStyle(document.querySelector('.drive-pad')).visibility === 'hidden', null, { timeout: 5000 });
    // La red acepta a quien juega al fútbol solo a pie.
    const pose = [spot.x, 1.2, spot.z, 0.3];
    assert.ok(valid(['p', pose, 0, 'voet', 'futbol', 'Luz', 1]));
    assert.ok(!valid(['p', pose, 0, 'auto', 'futbol', 'Luz', 1]));
    assert.ok(!valid(['p', pose, 0, 'voet', 'golf', 'Luz', 1]));
    // Encuadre con números: la cancha entera en pantalla y fuera de los controles.
    const frame = await page.evaluate(() => {
      const { ctx, modules } = quyca, { THREE, camera } = ctx, sp = modules.futbol.spot, v = new THREE.Vector3();
      modules.futbol.place({ball:[10,6]});
      dispatchEvent(new Event('resize'));
      modules.futbol.step(0);
      camera.updateMatrixWorld();
      modules.futbol.match.reset();
      const rects = ['.futbol-info', '.futbol-stick', '.futbol-kick', '.game-controls', '.game-tools']
        .map((sel) => {
          const e = document.querySelector(sel);
          if (!e || e.hidden || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden' || !e.querySelector('button:not([hidden])') && sel.startsWith('.game-')) return null;
          const r = e.getBoundingClientRect();
          return { sel, x: r.x, y: r.y, w: r.width, h: r.height };
        })
        .filter(Boolean);
      const outside = [], under = [], ndc = [];
      for (const [u, vv, y] of [[-10.5, -6.5, 0], [10.5, -6.5, 0], [10.5, 6.5, 0], [-10.5, 6.5, 0], [-10, 0, 1.4], [10, 0, 1.4], [0, 0, 1.8]]) {
        const x = sp.x + sp.ux * u + sp.vx * vv, z = sp.z + sp.uz * u + sp.vz * vv;
        v.set(x, ctx.drive.space.ground(x, z) + y, z).project(camera);
        const px = ((v.x + 1) / 2) * innerWidth, py = ((1 - v.y) / 2) * innerHeight;
        ndc.push([u, vv, +v.x.toFixed(2), +v.y.toFixed(2)]);
        if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) outside.push([u, vv]);
        for (const r of rects) if (px > r.x - 4 && px < r.x + r.w + 4 && py > r.y - 4 && py < r.y + r.h + 4) under.push([u, vv, r.sel]);
      }
      return { outside, under, rects: rects.map((r) => r.sel), ndc };
    });
    assert.deepEqual(frame.outside, [], `la cancha cabe en pantalla (${tag})`);
    assert.deepEqual(frame.under, [], `ningún punto de la cancha queda bajo el HUD (${tag}): ${JSON.stringify(frame.rects)}`);
    console.log(`${tag}: cancha en pantalla, NDC ${JSON.stringify(frame.ndc)}`);
    // Moverse: teclado (D, hacia la derecha de la cámara) o la palanca (a la derecha). Los pasos
    // se dan dentro de la página contra el reloj del juego: en un runner lento pasan pocos cuadros.
    await page.evaluate(() => quyca.modules.futbol.step(1 / 60, 130));
    const before = await state();
    const moved = await page.evaluate(({ mobile }) => {
      if (mobile) {
        const r = document.querySelector('.futbol-stick').getBoundingClientRect();
        document.querySelector('.futbol-stick').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: r.right - 10, clientY: r.y + r.height / 2, bubbles: true }));
      } else dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      for (let i = 0; i < 40; i++) quyca.step(1 / 60);
      const s = quyca.modules.futbol.state();
      if (mobile) dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 }));
      else dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
      quyca.step(1 / 60);
      return s;
    }, { mobile });
    assert.ok((mobile ? moved.me.v - before.me.v : moved.me.u - before.me.u) > 1.5, `la jugadora se movió (${JSON.stringify(before.me)} → ${JSON.stringify(moved.me)})`);
    assert.ok(moved.time < 120, 'el tiempo corre');
    // Patear con la tecla mantenida o el botón Patear: un segundo de juego mantenido, con pasos
    // dentro de la página, para que la fuerza no dependa de la velocidad del runner. El balón se
    // coloca justo antes de pulsar y la IA queda lejos: ningún cuadro real se cuela en medio.
    await page.evaluate(() => {
      const f = quyca.modules.futbol;
      f.step(1 / 60, 150);
      f.place({ ball: [-3, 0], me: [-3.8, 0, 0], players: { 1: [9, 5.5], 2: [-9, -5.5], 3: [9, -5.5], 4: [-9.2, 0], 5: [9.2, 0] } });
      quyca.ctx.renderer.render(quyca.ctx.scene, quyca.ctx.camera);
    });
    await shot('juego');
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      const info = await page.evaluate(() => quyca.info);
      const bytes = heap.usedSize + heap.backingStorageSize;
      console.log('Presupuesto móvil', {...info,bytes});
      assert.ok(info.calls > 0 && info.calls <= 120 && info.triangles > 0 && info.triangles <= 600000 && bytes <= 250e6);
      for (const type of ['pointercancel','lostpointercapture','blur']) {
        assert.ok(await page.evaluate(type => {
          const f = quyca.modules.futbol;
          f.place({ball:[-3,0],me:[-3.8,0,0],players:{2:[-9,5],1:[6,5],3:[8,5]}});
          document.querySelector('.futbol-kick').dispatchEvent(new PointerEvent('pointerdown',{pointerId:8}));
          f.step(.01,2);
          dispatchEvent(new PointerEvent(type,{pointerId:8}));
          f.step(.01);
          return !document.querySelector('.futbol-charge').classList.contains('on') && f.match.ball.vu === 0;
        },type),type);
      }
    }
    const kick = await page.evaluate(({ mobile }) => {
      const f = quyca.modules.futbol, charging = [];
      f.step(1 / 60, 60);
      f.place({ ball: [-3, 0], me: [-3.8, 0, 0], players: { 1: [9, 5.5], 2: [-9, -5.5], 3: [9, -5.5], 4: [-9.2, 0], 5: [9.2, 0] } });
      if (mobile) document.querySelector('.futbol-kick').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, bubbles: true }));
      else dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      for (let i = 0; i < 60; i++) {
        quyca.step(1 / 60);
        if (i % 10 === 0) charging.push(document.querySelector('.futbol-charge').classList.contains('on'));
      }
      const width = document.querySelector('.futbol-charge b').style.width;
      if (mobile) dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 }));
      else dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      quyca.step(1 / 60);
      quyca.step(1 / 60);
      return { charging, width, s: quyca.modules.futbol.state(), on: document.querySelector('.futbol-charge').classList.contains('on') };
    }, { mobile });
    assert.ok(kick.charging.slice(1).every(Boolean) && Number(kick.width.slice(0, -1)) >= 98, `la barra de fuerza se llena mientras se mantiene: ${JSON.stringify(kick.charging)} ${kick.width}`);
    assert.ok(kick.s.ball.vu > 15 && Math.abs(kick.s.ball.vv) < 3, `tiro cargado: balón a ${kick.s.ball.vu.toFixed(1)} m/s`);
    assert.ok(!kick.on);
    // Toque corto o F es un pase al compañero de adelante (F se lee en el paso de todo el juego).
    const pass = await page.evaluate(() => {
      const f = quyca.modules.futbol;
      f.step(1 / 60, 30);
      f.place({ ball: [-3, 0], me: [-3.8, 0, 0], players: { 2: [2, 3], 1: [6, 5], 3: [8, 5] } });
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
      quyca.step(1 / 60);
      quyca.step(1 / 60);
      dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
      return quyca.modules.futbol.state();
    });
    assert.ok(pass.ball.vv > 1 && pass.ball.vu > 0, `pase hacia el compañero en (2, 3): ${JSON.stringify(pass.ball)}`);
    // Gol: balón delante del arco, tiro a la esquina, el portero lejos. Sin suerte ni esperas.
    const goal = await page.evaluate(() => {
      const f = quyca.modules.futbol;
      f.step(1 / 60, 60);
      f.place({ ball: [8.6, 0.6], me: [7.8, 0.4, Math.atan2(0.15, 1.4)], players: { 5: [9.2, -1.3], 1: [4, 5], 3: [9, 5] } });
      const ok = f.kick(1, true);
      f.step(1 / 60, 20);
      return { ok, s: f.state() };
    });
    assert.ok(goal.ok && goal.s.phase === 'goal' && goal.s.score[0] === 1, `gol: ${JSON.stringify(goal.s.score)} ${goal.s.phase}`);
    assert.ok(/Amarillo 1 · 0 Azul/.test(await page.evaluate(() => document.querySelector('.futbol-info').textContent)), 'el marcador suma el gol');
    assert.equal(await page.evaluate(() => document.querySelector('.futbol-shout').textContent), '¡Goooool!');
    // Se congela el partido un instante para la captura; el grito del gol se queda hasta el saque.
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      quyca.ctx.paused = true;
      quyca.ctx.renderer.render(quyca.ctx.scene, quyca.ctx.camera);
    });
    await shot('gol');
    await page.evaluate(() => (quyca.ctx.paused = false));
    // Fin de la ronda: primero a tres. Después, otra vez desde cero.
    const end = await page.evaluate(() => {
      const f = quyca.modules.futbol;
      for (let g = 0; g < 2; g++) {
        f.step(1 / 60, 320);
        f.place({ ball: [8.6, -0.6], me: [7.8, -0.4, Math.atan2(-0.15, 1.4)], players: { 5: [9.2, 1.3], 1: [4, 5], 3: [9, 5] } });
        f.kick(1, true);
        f.step(1 / 60, 20);
      }
      f.step(1 / 60, 320);
      return f.state();
    });
    assert.deepEqual(end.score, [3, 0]);
    assert.equal(end.phase, 'end');
    assert.ok(await page.evaluate(() => document.querySelector('.futbol-shout').hidden));
    await page.waitForTimeout(100);
    assert.ok(/Ganó Amarillo 3 · 0/.test(await page.evaluate(() => document.querySelector('.futbol-panel').textContent)), 'panel de resultados');
    await shot('final');
    await page.evaluate(() => [...document.querySelectorAll('.futbol-panel button')].find((b) => b.textContent === 'Otra vez').click());
    await page.waitForTimeout(100);
    s = await state();
    assert.deepEqual(s.score, [0, 0]);
    assert.equal(s.phase, 'kickoff');
    assert.equal(await page.evaluate(() => quyca.ctx.paused), false);
    // Con otra persona conectada: ocupa un puesto, recibe el estado y la vista de red la dibuja
    // una sola vez, con la camiseta de su equipo.
    const net = await page.evaluate((spot) => {
      const { ctx, modules } = quyca, f = modules.futbol, sent = [];
      f.step(1 / 60, 150);
      ctx.net.send = (type, data) => (sent.push([type, data]), true);
      ctx.peers.set('luz', { x: spot.x + spot.ux * 3 + spot.vx * 3, y: 1.2, z: spot.z + spot.uz * 3 + spot.vz * 3, yaw: 0, speed: 0, mode: 'futbol', vehicle: 'voet', name: 'Luz', color: '#7fd' });
      f.step(.05,3);
      const emit = (type,data) => ctx.bus.emit('net:msg',{from:'luz',type:'futbol:'+type,data});
      const latest = () => sent.filter(([type]) => type === 'futbol:state2').at(-1)[1];
      const command = () => { const {round,seq,owner} = latest(); return {round,seq,owner}; };
      emit('join2',command());
      const sprites = ctx.scene.children.filter((o) => o.isSprite).length;
      f.step(1 / 60, 30);
      const step = f.peerStep('luz');
      modules.net.draw();
      const after = f.state();
      const matches = sent.filter(([type]) => type === 'futbol:state2');
      // Luz patea desde su pantalla: quien lleva el partido lo aplica si ella tiene el balón cerca.
      f.place({ ball: [3, 3], players: { 5: [9.2, 0] } });
      const still = f.state().ball;
      const kick = {...command(),p:.9,s:1,pose:[3,3,0,0,0]};
      emit('kick2',{...kick,pose:[0,0,0,0,0]});
      emit('kick2',{...kick,round:kick.round-1});
      emit('kick2',{...kick,p:2});
      emit('kick',{p:.9,s:1});
      const rejected = f.state().ball;
      emit('kick2',kick);
      const kicked = f.state().ball;
      // Al salir, Luz hereda el partido. El antiguo titular mira y vuelve sin reiniciarlo.
      f.stop();
      f.step(.01);
      const d = {...latest(),owner:'luz',seq:latest().seq+1,ids:[null,'luz',null,null,null,null],b:[5,1,.22,0,0,0],s:[0,2],t:77.5,ls:1};
      emit('state2',d);
      f.step(.01);
      const spectator = f.state();
      ctx.net.hostId = 'ik';
      f.start();
      emit('state2',{...d,seq:d.seq+1,ids:['ik','luz',null,null,null,null]});
      f.step(1 / 60, 10);
      const follower = f.state();
      const me0 = follower.me.u;
      f.place({ ball: [me0 + 0.5, follower.me.v], me: [me0, follower.me.v, 0] });
      f.kick(1, true);
      const mine = sent.filter(([type]) => type === 'futbol:kick2');
      ctx.net.hostId = undefined;
      ctx.peers.delete('luz');
      return { spectator, rejected, after, matches, still, kicked, follower, sprites, spritesAfter: ctx.scene.children.filter((o) => o.isSprite).length, mine, step, nadie: f.peerStep('nadie') };
    }, spot);
    assert.deepEqual(net.still, net.rejected);
    assert.equal(net.spectator.playing,false);
    assert.equal(net.spectator.ball.u,5);
    assert.deepEqual(net.after.humans, ['ik', 'luz'], 'Luz ocupa el segundo puesto');
    assert.equal(net.after.players[1][0], 'luz');
    assert.ok(net.matches.length > 0 && net.matches.every(([, d]) => valid(['m', 'futbol:state2', d]) && d.ph === 'play' && d.b.length === 6), `estado del partido por la red: ${net.matches.length} mensajes`);
    assert.ok(Math.hypot(net.kicked.u - net.still.u, net.kicked.v - net.still.v) > 0.01 || Math.hypot(net.kicked.vu, net.kicked.vv) > 1, 'el toque de Luz mueve el balón');
    // La vista de red dibuja a Luz (su etiqueta) y le presta la camiseta de Azul y su paso.
    assert.equal(net.spritesAfter, net.sprites + 1, 'la vista de red dibuja a quien juega fútbol');
    assert.deepEqual(net.step, { shirt: '#2e6fd6', clip: net.after.players[1][5] > 5 ? 'run' : net.after.players[1][5] > 0.3 ? 'walk' : 'idle' }, `peerStep presta camiseta y paso: ${JSON.stringify(net.step)}`);
    assert.equal(net.nadie, null);
    assert.equal(net.follower.leader, false);
    assert.deepEqual(net.follower.score, [0, 2]);
    assert.ok(Math.abs(net.follower.time - 77.5) < 0.3 && net.follower.ball.u > 4, `esta pantalla sigue el estado recibido (${JSON.stringify(net.follower.ball)})`);
    assert.equal(net.mine.length, 1, 'mi toque viaja a quien lleva el partido');
    assert.ok(net.matches.concat(net.mine).every(([type, d]) => valid(['m', type, d])), 'los mensajes del fútbol pasan la validación');
    // Salir: Esc o Parar. La jugadora se queda a un costado de la cancha.
    await page.evaluate(() => {
      quyca.ctx.bus.emit('net:msg', { from: 'luz', type: 'futbol:state2', data: { b: [0, 0, 0.22, 0, 0, 0], s: [0, 0], t: 120, ph: 'play', ff: -1, lt: -1, ls: -1, win: -2, ai: [] } });
      quyca.modules.futbol.step(1 / 60, 2);
    });
    if (mobile) await page.locator('.futbol-stop').click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    s = await state();
    assert.equal(s.playing, false);
    assert.equal(await page.evaluate(() => quyca.ctx.player.busy), false);
    assert.equal(await page.evaluate(() => quyca.ctx.player.mode), 'voet');
    assert.ok(await page.evaluate(() => !document.querySelector('.futbol-stage').classList.contains('on') && !quyca.ctx.paused));
    assert.ok(await page.evaluate(() => quyca.modules.futbol.near()), 'sigue junto a la cancha');
    const control = await page.evaluate(() => {
      const {ctx,modules} = quyca, f = modules.futbol, sent = [];
      ctx.net.send = (type,data) => { sent.push({type,data}); return true; };
      const buttons = Array.from({length:16}, () => ({pressed:false,value:0}));
      const original = Object.getOwnPropertyDescriptor(navigator,'getGamepads');
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons,axes:[0,0,0,0]}]});
      const tap = i => {
        for (const pressed of [true,false]) {
          buttons[i] = {pressed,value:Number(pressed)};
          quyca.step(.01);
        }
      };
      tap(2); tap(13); tap(12); tap(0);
      const started = f.playing && !ctx.paused;
      const s = f.spot, peer = {x:s.x,z:s.z,mode:'futbol',vehicle:'voet',yaw:0,speed:0,name:'Luz',y:s.y};
      ctx.peers.set('luz',peer);
      f.step(.05,3);
      const latest = () => sent.filter(m=>m.type==='futbol:state2').at(-1).data;
      const emit = (type,data) => ctx.bus.emit('net:msg',{type:'futbol:'+type,from:'luz',data});
      emit('join2',latest());
      f.match.score[0] = 2;
      f.place({ball:[0,0]}); f.step(.001);
      f.place({ball:[10.5,0]}); f.step(.001);
      const third = latest(), pending = f.state().pending;
      emit('ack2',third);
      const confirmed = !f.state().pending;
      tap(1);
      const exited = !f.playing && !ctx.paused;
      const next = {...third,owner:'luz',ids:[null,'luz',null,null,null,null],seq:third.seq+1,pending:false};
      emit('state2',next);
      f.start(); f.step(.02);
      const waiting = f.state().waiting && !f.state().me && !f.state().leader;
      tap(9);
      const cancelled = !f.playing;
      f.start(); f.step(.05,165);
      const expired = !f.playing && !f.state().leader;
      f.start(); ctx.peers.delete('luz'); f.step(.02);
      const disconnected = !f.playing && !f.state().leader && !ctx.player.busy;
      if (original) Object.defineProperty(navigator,'getGamepads',original); else delete navigator.getGamepads;
      return {started,exited,waiting,cancelled,expired,disconnected,pending,confirmed,goal:third.ph==='goal' && third.s[0]===3,
        ring:!!ctx.scene.getObjectByName('futbol:ring')};
    });
    for (const [key,value] of Object.entries(control)) assert.ok(value, `${key}: ${JSON.stringify(control)}`);
    assert.deepEqual([...errors, ...(await page.evaluate(() => quyca.errors))], []);
  } finally {
    await close();
  }
}
