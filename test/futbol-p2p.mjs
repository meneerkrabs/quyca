// Prueba adicional con dos mundos completos y señalización real: node test/futbol-p2p.mjs
// Dos personas conectadas juegan el mismo partido: el que lleva el partido marca un gol y la otra
// pantalla recibe el estado (marcador, balón y fase) por la red de verdad.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const runs = [];
try {
  let hash = '';
  for (const name of ['Sol', 'Mar']) {
    const run = await open({ query: 'test&net=1&taal=es' + hash });
    runs.push(run);
    const { page } = run;
    // A pie, junto al letrero de la cancha, antes de conectar.
    await page.evaluate(() => {
      const { ctx, modules } = quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle', { vehicle: 'voet' });
      const s = modules.futbol.spot;
      ctx.bus.emit('teleport', { x: s.x + s.vx * 12, z: s.z + s.vz * 12, yaw: 0 });
    });
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByText('Conectar', { exact: true }).click();
    await page.waitForFunction(() => quyca.ctx.net.id !== 'ik');
    hash = new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a, b] = runs.map((run) => run.page);
  // Cada pantalla ve a la otra antes de empezar a jugar.
  await Promise.all([a, b].map((page) => page.waitForFunction(() => quyca.ctx.peers.size === 1 && [...quyca.ctx.peers.values()].every((p) => p.mode), null, { timeout: 90000 })));
  // El anfitrión del mundo llega después de la otra persona y ya ve su partido.
  const host = await a.evaluate(() => quyca.ctx.net.host) ? a : b;
  for (const page of [host === a ? b : a, host]) {
    if (page === host) await page.waitForFunction(() => quyca.modules.futbol.state().humans.length === 1, null, {timeout:30000});
    await page.waitForFunction(() => quyca.modules.futbol.near());
    assert.ok(await page.evaluate(() => quyca.modules.futbol.open()), 'el menú del fútbol abre junto a la cancha');
    await page.waitForTimeout(200);
    await page.evaluate(() => [...document.querySelectorAll('.futbol-panel button')].find((b) => b.textContent === 'Jugar').click());
    await page.waitForTimeout(300);
  }
  // Las dos juegan el mismo partido: en cada pantalla hay dos personas en la cancha.
  await Promise.all([a, b].map((page) => page.waitForFunction(() => { const s = quyca.modules.futbol.state(); return s?.playing && s.humans.length === 2 && s.players.filter((q) => q[0] !== null && q[0] !== undefined).length >= 2; }, null, { timeout: 30000 })));
  const before = await Promise.all([a, b].map((page) => page.evaluate(() => quyca.modules.futbol.state())));
  console.log('personas por pantalla:', before.map((s) => s.humans.join('+')), 'líder:', before.map((s) => s.leader));
  assert.ok(before[0].leader !== before[1].leader, 'una sola pantalla lleva el partido');
  const leader = before[0].leader ? a : b, other = before[0].leader ? b : a;
  assert.equal(other, host, 'el anfitrión no desplaza a quien inició el partido');
  const team = before[before[0].leader ? 0 : 1].me.team;
  // La pantalla que sigue el partido anota lo que recibe: hasta dónde llega el balón y las fases.
  await other.evaluate(() => {
    window.__visto = { balon: 0, fases: new Set() };
    window.__ojo = setInterval(() => {
      const s = quyca.modules.futbol.state();
      if (!s) return clearInterval(window.__ojo);
      window.__visto.balon = Math.max(window.__visto.balon, Math.abs(s.ball.u));
      window.__visto.fases.add(s.phase);
    }, 40);
  });
  // Gol del equipo de quien lleva el partido: balón delante del arco rival, tiro a la esquina,
  // el portero rival lejos. El equipo 0 ataca hacia +u y el 1 hacia -u.
  const sign = team === 0 ? 1 : -1;
  const { ok, antes, otro, s } = await leader.evaluate(({ sign, team }) => {
    const f = quyca.modules.futbol;
    f.step(1 / 60, 150);
    const antes = { fase: f.state().phase, me: f.state().me, balon: f.state().ball };
    // La otra persona está en su propia mitad, delante del arco al que se tira: se tira a la
    // esquina más lejos de ella.
    const s0 = f.state(), mi = s0.humans[s0.me.slot];
    const otro = s0.players.find((q) => q[0] && q[0] !== mi);
    const vOtro = otro ? otro[4] : 0, c = vOtro >= 0 ? -1 : 1;
    // El portero rival lejos de la esquina donde va el tiro; el propio, en su sitio. El equipo 0
    // defiende el arco de -u (portero 4) y el 1 el de +u (portero 5).
    const rival = team === 0 ? 5 : 4, propio = team === 0 ? 4 : 5;
    const lejos = { 2: [sign * 4, 5], 3: [sign * 9, 5], [propio]: [-sign * 9.2, 0], [rival]: [sign * 9.2, -c * 1.3] };
    f.place({ ball: [sign * 8.6, c * 0.9], me: [sign * 7.8, c * 0.7, Math.atan2(c * 0.15, sign * 1.4)], players: lejos });
    const ok = f.kick(1, true);
    f.step(1 / 60, 20);
    return { ok, antes, otro, s: f.state() };
  }, { sign, team });
  console.log(`líder en el equipo ${team}; la otra persona está en ${JSON.stringify(otro?.slice(3, 5))}; tras el tiro ${JSON.stringify({ ok, score: s.score, phase: s.phase, ball: s.ball })}`);
  assert.ok(ok && s.score[team] === 1, `gol en la pantalla que lleva el partido: ${JSON.stringify(s.score)}`);
  assert.ok(s.pending, 'no se confirma el gol antes de recibir respuesta');
  // La otra pantalla recibe el gol por la red.
  await other.waitForFunction((team) => quyca.modules.futbol.state()?.score[team] === 1, team, { timeout: 20000 });
  await other.waitForTimeout(400);
  const visto = await other.evaluate(() => { clearInterval(window.__ojo); const v = window.__visto; return { balon: v.balon, fases: [...v.fases] }; });
  const marcador = await other.evaluate(() => quyca.modules.futbol.state().score);
  console.log(`la otra pantalla recibió: marcador ${JSON.stringify(marcador)}, balón hasta u=${visto.balon.toFixed(1)}, fases ${visto.fases.join(',')}`);
  assert.ok(visto.balon > 4, `la otra pantalla vio el balón acercarse al arco (u=${visto.balon.toFixed(1)})`);
  assert.ok(visto.fases.includes('goal'), `la otra pantalla vio la fase de gol: ${visto.fases.join(',')}`);
  assert.ok(/1 · 0|0 · 1/.test(await other.evaluate(() => document.querySelector('.futbol-info').textContent)), 'el marcador de la otra pantalla suma el gol');
  await Promise.all([a,b].map(page => page.waitForFunction(() => !quyca.modules.futbol.state().pending)));
  await leader.evaluate(() => quyca.modules.futbol.stop());
  await other.waitForFunction(() => quyca.modules.futbol.state().leader);
  assert.deepEqual(await other.evaluate(() => quyca.modules.futbol.state().score),marcador,'el relevo conserva el gol confirmado');
  await other.evaluate(() => quyca.modules.futbol.stop());
  // Ambas personas pulsan Jugar sin que ninguna haya visto la pose de la otra en la cancha.
  await Promise.all([a,b].map(page => page.waitForFunction(() => {
    const peers = [...quyca.ctx.peers.values()];
    return peers.length === 1 && peers[0].mode === 'voet' && quyca.modules.futbol.near();
  })));
  await Promise.all([a,b].map(page => page.evaluate(() => {
    const {ctx,modules:{futbol}} = quyca;
    ctx.renderer.setAnimationLoop(null);
    if (!futbol.start() || !futbol.state().leader) throw Error('Se esperaba un inicio independiente');
  })));
  for (const page of [a,b]) await page.evaluate(() => {
    let last = performance.now();
    quyca.ctx.renderer.setAnimationLoop(t => {
      quyca.step(Math.min(.05,Math.max(0,(t-last)/1000)));
      last=t;
    });
  });
  await Promise.all([a,b].map(page => page.waitForFunction(() => {
    const s = quyca.modules.futbol.state();
    return s.me && !s.waiting && s.humans.length === 2;
  })));
  const simultaneous = await Promise.all([a,b].map(page => page.evaluate(() => quyca.modules.futbol.state())));
  assert.notEqual(simultaneous[0].leader,simultaneous[1].leader);
  assert.deepEqual(simultaneous[0].humans,simultaneous[1].humans);
  assert.notEqual(simultaneous[0].me.slot,simultaneous[1].me.slot);
  console.log('Relevo confirmado e inicios simultáneos: puestos',simultaneous.map(s => s.me.slot));
  for (const { page, errors } of runs) {
    assert.deepEqual(await page.evaluate(() => quyca.errors), []);
    assert.deepEqual(errors, []);
  }
  console.log('Dos personas conectadas jugaron el mismo partido y las dos vieron el gol');
} finally { await Promise.all(runs.map((run) => run.close())); }
