import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, BALL, PITCH, ROUND, KICKOFF, GOAL_PAUSE, SLOTS, TEAMS, toWorld, toLocal, gameYaw, roundOver } from '../src/futbol/model.js';
import { valid } from '../src/net/protocol.js';

const hyp = Math.hypot;
// Avanza la simulación hasta que se cumpla una condición, con pasos de 1/60 s.
function until(m, cond, seconds = 10, opts = {}) {
  for (let i = 0; i < seconds * 60; i++) {
    m.step(1 / 60, opts);
    if (cond(m)) return i / 60;
  }
  return -1;
}
// Avanza un tiempo con pasos de 1/60 s (la simulación limita cada paso a 50 ms).
function run(m, seconds, opts = {}) {
  for (let i = 0; i < seconds * 60; i++) m.step(1 / 60, opts);
}
// Un partido en juego, con la IA quieta para probar la física y las reglas.
function playing({ ai = false } = {}) {
  const m = new Match();
  m.setHumans(['ik']);
  until(m, (x) => x.phase === 'play', KICKOFF + 1, { ai });
  assert.equal(m.phase, 'play');
  return m;
}
// Todos los puestos de la IA lejos del balón.
function quiet(m) {
  m.place({ ball: [0, 0], players: { 1: [9, 5], 2: [-9, -5], 3: [9, -5], 4: [-9.2, 0], 5: [9.2, 0] }, me: [-1, -4] });
}

test('física del balón en la arena: rueda, frena y se para', () => {
  const m = playing();
  quiet(m);
  Object.assign(m.ball, { u: -8, v: 0, y: BALL.radius, vu: 6, vv: 0, vy: 0 });
  let d = 0, prev = m.ball.u;
  for (let i = 0; i < 300; i++) {
    m.step(1 / 60, { ai: false });
    d += m.ball.u - prev;
    prev = m.ball.u;
  }
  // 6 m/s con 4 m/s² de frenado recorren 4,5 m; el balón acaba parado dentro de la cancha.
  assert.ok(Math.abs(d - 4.5) < 0.15, `recorrió ${d.toFixed(2)} m`);
  assert.equal(m.ball.vu, 0);
  assert.equal(m.phase, 'play');
});

test('rebote y gravedad: cada bote pierde energía y el balón cae con 9,81 m/s²', () => {
  const m = playing();
  quiet(m);
  Object.assign(m.ball, { u: 0, v: 0, y: 2, vu: 0, vv: 0, vy: 0 });
  let apex = 0, bounces = 0, wasFalling = false;
  for (let i = 0; i < 240; i++) {
    m.step(1 / 60, { ai: false });
    if (m.ball.vy > 0) apex = Math.max(apex, m.ball.y);
    if (wasFalling && m.ball.vy > 0) bounces++;
    wasFalling = m.ball.vy < 0;
  }
  assert.ok(bounces >= 2, `botó ${bounces} veces`);
  // Cae desde 1,78 m (el centro a 2 m menos el radio) y sube hasta 0,42² de eso por encima del suelo.
  assert.ok(apex - BALL.radius > 0.27 && apex - BALL.radius < 0.36, `primer bote ${(apex - BALL.radius).toFixed(2)} m (1,78 m × 0,42² ≈ 0,31)`);
  assert.equal(m.ball.y, BALL.radius);
  // Caída libre desde 2 m (1,78 m hasta el radio): unos 0,60 s en tocar el suelo.
  Object.assign(m.ball, { u: 0, v: 0, y: 2, vu: 0, vv: 0, vy: 0 });
  const t = until(m, (x) => x.ball.y <= BALL.radius, 2, { ai: false });
  assert.ok(Math.abs(t - 0.6) < 0.03, `cayó en ${t.toFixed(2)} s`);
});

test('patear: la fuerza viene de cuánto se mantiene y el toque corto es un pase', () => {
  const m = playing();
  m.place({ ball: [2, 0], me: [1.2, 0], players: { 2: [6, 0.5] } });
  m.me.facing = 0;
  assert.ok(m.humanKick(m.me, { power: 1, shot: true }));
  assert.ok(Math.abs(m.ball.vu - 16) < 0.01 && m.ball.vv === 0, `tiro a ${m.ball.vu.toFixed(1)} m/s`);
  assert.equal(m.lastTouch, 0);
  // Enfriamiento: no patea dos veces seguidas aunque tenga el balón al lado.
  assert.equal(m.humanKick(m.me, { power: 1, shot: true }), false);
  run(m, 0.4, { ai: false });
  m.place({ ball: [2, 0], me: [1.2, 0], players: { 2: [6, 0.5] } });
  assert.ok(m.humanKick(m.me, { power: 0.3, shot: true }));
  assert.ok(Math.abs(m.ball.vu - 11.1) < 0.01, `tiro suave a ${m.ball.vu.toFixed(1)} m/s`);
  // Toque corto: el balón va hacia el compañero de adelante (2), no recto.
  run(m, 0.4, { ai: false });
  m.place({ ball: [2, 0], me: [1.2, 0], players: { 2: [6, 3] } });
  assert.ok(m.humanKick(m.me, { power: 0.2, shot: false }));
  const angle = Math.atan2(m.ball.vv, m.ball.vu);
  assert.ok(angle > 0.5 && angle < 1.0, `pase con ángulo ${angle.toFixed(2)} hacia el compañero en (6, 3)`);
  // Ayuda de puntería: mirando cerca del arco, el tiro se acerca al centro.
  run(m, 0.4, { ai: false });
  m.place({ ball: [6, 2], me: [5.3, 2.3], players: { 5: [9.2, -1.3] } });
  m.me.facing = 0;
  assert.ok(m.humanKick(m.me, { power: 0.8, shot: true }));
  assert.ok(m.ball.vv < 0, `tiro corregido hacia el arco (vv ${m.ball.vv.toFixed(2)})`);
});

test('ayuda de puntería igual para los dos equipos: quien ataca hacia -u también tira al centro', () => {
  // La segunda persona de un partido juega en el equipo 1 y, cerca del arco, mira alrededor de
  // 180°. El giro hasta el centro del arco debe ser el corto también cuando el rumbo y el arco
  // quedan a un lado y a otro del cambio de signo del ángulo.
  for (const me of ['ana', 'zoe']) {
    const m = new Match();
    m.setHumans(['ana', 'zoe'], { me });
    until(m, (x) => x.phase === 'play', KICKOFF + 1, { ai: false });
    const team = m.me.team, sign = team === 0 ? 1 : -1;
    for (const c of [1, -1]) {
      m.place({ ball: [sign * 8.6, c * 0.6], me: [sign * 7.8, c * 0.4, Math.atan2(c * 0.15, sign * 1.4)], players: { 2: [sign * 4, 5], 3: [sign * 9, 5], 4: [-sign * 9.2, 0], 5: [sign * 9.2, -c * 1.3] } });
      assert.ok(m.humanKick(m.me, { power: 1, shot: true }));
      const lateral = Math.abs(m.ball.vv);
      assert.ok(lateral < 1, `equipo ${team}, lado ${c}: el tiro va recto al arco (lateral ${lateral.toFixed(2)} m/s)`);
      for (let i = 0; i < 30; i++) m.step(1 / 60, { ai: false });
      assert.equal(m.phase, 'goal', `equipo ${team}, lado ${c}: gol`);
    }
    assert.equal(m.score[team], 2);
    assert.equal(m.score[1 - team], 0);
  }
});
test('gol: el balón dentro del arco suma, celebra y saca quien lo recibió', () => {
  const m = playing();
  m.place({ ball: [8.5, 0.6], me: [7.6, 0.4], players: { 5: [9.2, -1.3], 1: [4, 5], 3: [9, 5] } });
  m.me.facing = Math.atan2(0.2, 1.5);
  assert.ok(m.humanKick(m.me, { power: 1, shot: true }));
  const t = until(m, (x) => x.phase === 'goal', 3, { ai: false });
  assert.ok(t > 0 && t < 1, `gol tras ${t.toFixed(2)} s`);
  assert.deepEqual(m.score, [1, 0]);
  assert.equal(m.kickoff, 1);
  assert.ok(m.events.some((e) => e.kind === 'goal' && e.team === 0));
  // El balón se queda en la red y nadie lo saca.
  run(m, 0.5, { ai: false });
  assert.ok(m.ball.u > PITCH.length / 2);
  // Después de la pausa, saque para azul con el marcador intacto.
  run(m, GOAL_PAUSE + 0.05, { ai: false });
  assert.equal(m.phase, 'kickoff');
  assert.deepEqual(m.score, [1, 0]);
  assert.equal(m.kickoff, 1);
  // Un balón que pasa por fuera del arco no es gol.
  until(m, (x) => x.phase === 'play', KICKOFF + 1, { ai: false });
  m.place({ ball: [10.5, 3] });
  m.step(1 / 60, { ai: false });
  assert.equal(m.phase, 'out');
  assert.deepEqual(m.score, [1, 0]);
});

test('fin de la ronda: primero a tres o al cumplirse el tiempo', () => {
  const m = playing();
  for (let g = 0; g < 3; g++) {
    m.phase = 'play';
    m.place({ ball: [8.5, -0.6], me: [7.6, -0.4], players: { 5: [9.2, 1.3] } });
    m.me.facing = Math.atan2(-0.2, 1.5);
    assert.ok(m.humanKick(m.me, { power: 1, shot: true }));
    until(m, (x) => x.phase === 'goal', 3, { ai: false });
    run(m, GOAL_PAUSE + 0.05, { ai: false });
  }
  assert.deepEqual(m.score, [3, 0]);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, 0);
  assert.ok(m.events.some((e) => e.kind === 'end' && e.team === 0));
  // Por tiempo: empate sin goles.
  const n = playing();
  n.time = 0.05;
  run(n, 0.1, { ai: false });
  assert.equal(n.phase, 'end');
  assert.equal(n.winner, -1);
  assert.equal(roundOver([3, 1], 40), true);
  assert.equal(roundOver([1, 1], 0), true);
  assert.equal(roundOver([2, 2], 1), false);
});

test('fuera: el balón vuelve a la cancha y lo juega el otro equipo', () => {
  const m = playing();
  quiet(m);
  Object.assign(m.ball, { u: 0, v: 5.5, vu: 0, vv: 6, vy: 0 });
  m.lastTouch = 0;
  until(m, (x) => x.phase === 'out', 2, { ai: false });
  assert.equal(m.phase, 'out');
  assert.equal(m.awarded, 1);
  const spot = { ...m.spot };
  run(m, 1.3, { ai: false });
  assert.equal(m.phase, 'play');
  assert.deepEqual([m.ball.u, m.ball.v], [spot.u, spot.v]);
  assert.equal(m.freeFor, 1);
  assert.ok(Math.abs(m.ball.v) <= PITCH.width / 2);
  // Durante el saque, amarillo no puede patear aunque tenga el balón al lado.
  m.me.u = m.ball.u - 0.5;
  m.me.v = m.ball.v;
  assert.equal(m.humanKick(m.me, { power: 1, shot: true }), false);
  run(m, 2, { ai: false });
  assert.equal(m.freeFor, -1);
  assert.equal(m.humanKick(m.me, { power: 1, shot: true }), true);
});

test('portero: cubre el arco siguiendo el balón y despeja cuando lo tiene', () => {
  const m = playing();
  m.place({ ball: [7, -1], me: [-3, -4], players: { 1: [-3, 3], 2: [-8, 5], 3: [-6, -4] } });
  run(m, 1);
  const k = m.players[5];
  assert.ok(Math.abs(k.v + 1) < 0.5 && k.u > 8.5 && k.u < 9.6, `portero en (${k.u.toFixed(1)}, ${k.v.toFixed(1)})`);
  // Balón parado junto al portero: lo despeja hacia el campo contrario, a un compañero.
  m.place({ ball: [9, -1], players: { 5: [9.2, -1], 1: [-3, 3] } });
  until(m, (x) => hyp(x.ball.vu, x.ball.vv) > 3, 2);
  assert.equal(m.kicker, 5);
  assert.ok(m.ball.vu < 0, `despeje hacia el campo contrario (vu ${m.ball.vu.toFixed(1)})`);
  assert.ok(m.events.every((e) => e.kind !== 'goal'));
  // Un tiro raso al centro del arco lo detiene el portero que está a la vista.
  const s = playing();
  s.place({ ball: [-6, 0], players: { 4: [-9.2, 0], 5: [9.2, 0] } });
  run(s, 0.3);
  Object.assign(s.ball, { u: -6, v: 0, y: BALL.radius, vu: -14, vv: 0, vy: 0 });
  run(s, 1);
  assert.deepEqual(s.score, [0, 0]);
  assert.ok(s.ball.u > -PITCH.length / 2, `el balón no entró (u ${s.ball.u.toFixed(2)})`);
});

test('la IA juega: va al balón, conduce y tira al arco', () => {
  const m = playing({ ai: true });
  // Sin personas cerca: azul (1) es el más cercano al balón en su equipo y tiene el arco cerca.
  m.place({ ball: [-6, 0], me: [6, -5], players: { 1: [-3, 0], 3: [0, 4], 4: [-9.2, 1.4] } });
  let shot = false, minD = Infinity;
  for (let i = 0; i < 60 * 4 && !(shot = m.kicker === 1 && hyp(m.ball.vu, m.ball.vv) > 10); i++) {
    m.step(1 / 60, { input: null });
    minD = Math.min(minD, Math.hypot(m.players[1].u - m.ball.u, m.players[1].v - m.ball.v));
  }
  assert.ok(minD < 0.95, `el jugador 1 llegó al balón (a ${minD.toFixed(2)} m)`);
  assert.ok(shot, 'azul terminó tirando');
  assert.equal(m.kicker, 1);
  // El compañero de amarillo (2) acompaña la jugada hacia el balón cuando no es el más cercano.
  const n = playing({ ai: true });
  n.place({ ball: [6, -3], me: [5, -2.5], players: { 1: [4, 5], 3: [9, 5] } });
  run(n, 1.5);
  assert.ok(n.players[2].u > -2.5, `el 2 se corrió hacia el balón (u ${n.players[2].u.toFixed(1)})`);
});

test('seis puestos fijos: no se desplaza a nadie y la IA cubre las bajas', () => {
  const m = playing();
  m.setHumans(['ana', 'ik', 'zoe'], { me: 'ik' });
  assert.equal(m.me.index, 0);
  m.setHumans(['ik', 'ana', 'zoe', 'b', 'c', 'd', 'e'], { me: 'e' });
  assert.equal(m.players.length, SLOTS.length);
  assert.equal(m.me, null);
  assert.equal(m.slotOf('d').role, 'keeper');
  m.setHumans(['zoe', 'ik'], { me: 'zoe' });
  assert.equal(m.me.index, 2);
  assert.equal(m.players[1].human, null);
});

test('relevo en saque inicial, juego, fuera y tercer gol sin transiciones del invitado', () => {
  for (const phase of ['kickoff', 'play', 'out', 'goal']) {
    const m = playing(), n = new Match();
    m.setHumans(['ik','ana']);
    if (phase === 'kickoff') m.reset(1);
    if (phase === 'out') { m.lastTouch = 0; m.place({ball:[2,7]}); m.check(); }
    if (phase === 'goal') { m.score[0] = 2; m.place({ball:[10.5,0]}); m.check(); }
    run(m, .35, {ai:false});
    const s = m.pack();
    assert.ok(valid(['m','futbol:state2',s]));
    assert.equal(n.apply(s), phase === 'kickoff' ? 0 : 1);
    run(n, 4, {remote:true});
    assert.equal(n.phase, phase);
    assert.equal(n.timer, m.timer);
    assert.equal(n.time, m.time);
    n.setHumans(['ana']);
    run(n, .95, {ai:false});
    if (phase === 'out') {
      assert.equal(n.freeFor, 1);
      assert.equal(n.ball.u, 2);
      const third = new Match();
      third.apply(n.pack());
      assert.equal(third.freeTimer, n.freeTimer);
    }
    if (phase === 'play') assert.ok(n.time < m.time);
    run(n, 2, {ai:false});
    assert.equal(n.phase, phase === 'goal' ? 'end' : 'play');
    if (phase === 'goal') assert.equal(n.winner, 0);
    for (const bad of [{ph:'otro'}, {s:[-1,2]}, {t:121}, {b:[0,0,1,100,0,0]}, {ai:[]}, {ids:Array(6).fill('a')}, {timer:Infinity}, {ft:-1}])
      assert.equal(n.apply({...s,...bad}), -1);
  }
});

test('a 50 ms el tiro máximo no atraviesa el poste', () => {
  const m = playing();
  m.place({ball:[9.6,1.5]});
  m.ball.vu = 16;
  m.step(.05, {ai:false});
  assert.ok(m.ball.vu < 0 && m.phase === 'play');
});

test('coordenadas de la cancha y rumbo', () => {
  const uz = Math.sqrt(1 - 0.81), spot = { x: 1900, z: -5120, ux: 0.9, uz, vx: -uz, vz: 0.9 };
  const w = toWorld(spot, 10, -3);
  const l = toLocal(spot, w.x, w.z);
  assert.ok(Math.abs(l.u - 10) < 1e-9 && Math.abs(l.v + 3) < 1e-9);
  // Mirando hacia u positivo (este, con componente sur): el rumbo del juego apunta a ese vector.
  const yaw = gameYaw(spot, 0);
  assert.ok(Math.abs(Math.sin(yaw) + spot.ux) < 1e-9 && Math.abs(Math.cos(yaw) + spot.uz) < 1e-9);
  assert.equal(TEAMS.length, 2);
  assert.equal(ROUND.seconds, 120);
});

test('la red acepta a quien juega al fútbol solo a pie', () => {
  const pose = [1900, 2.5, -5120, 0.3];
  assert.ok(valid(['p', pose, 0, 'voet', 'futbol', 'Luz', 1]));
  assert.ok(!valid(['p', pose, 0, 'auto', 'futbol', 'Luz', 1]), 'en carro no');
  assert.ok(!valid(['p', pose, 0, 'voet', 'futbol2', 'Luz', 1]));
  assert.ok(valid(['p', pose, 0, 'voet', 'voet', 'Luz', 1]));
});

import { Session } from '../src/futbol/session.js';
import { findSpot } from '../src/futbol/spot.js';
import { readFile } from 'node:fs/promises';
import { loadWorld } from '../src/world.js';
import { makeSpace } from '../src/drive/space.js';
import { plantList } from '../src/nature/forest.js';

test('la cancha y el margen quedan en la arena sin invadir el paseo peatonal', async () => {
  const world = await loadWorld(undefined, {}, undefined, async file => new Response(await readFile(file)));
  const space = makeSpace(world, new Map());
  const spot = findSpot({ world, drive: { space } }, { avoid: plantList(world) });
  assert.ok(spot);
  for (let u = -12; u <= 12; u += .5) for (let v = -8; v <= 8; v += .5) {
    const {x,z} = toWorld(spot,u,v);
    assert.equal(space.surface(x,z), 'sand');
    assert.ok(!space.at(x,z));
  }
});

test('la cancha no cae en la pista de baile cuando no hay terreno', () => {
  assert.equal(findSpot({world:{land:[]}, drive:{space:{ground:()=>1}}}), null);
});

test('el anfitrión que llega tarde sigue el partido, releva y descarta mensajes viejos', () => {
  const a = new Session(new Match()), b = new Session(new Match());
  a.begin('zoe');
  a.match.place({ball:[2,7]});
  a.match.check();
  const first = a.state();
  assert.ok(b.receive('zoe', first, 'ana', ['zoe']));
  assert.equal(b.match.me,null);
  assert.equal(b.receive('zoe', first, 'ana', ['zoe']),false);
  assert.equal(b.receive('ana', {...first,seq:4}, 'ana', ['zoe']),false);
  a.match.setHumans(['zoe','ana']);
  assert.ok(b.receive('zoe',a.state(),'ana',['zoe','ana']));
  assert.equal(b.match.me.index,1);
  b.reconcile(['ana']);
  assert.equal(b.owner,'ana');
  assert.equal(b.match.phase,'out');
  assert.equal(b.match.players[0].human,null);
  assert.equal(b.receive('zoe',a.state(),'ana',['zoe','ana']),false);
  const old = b.state();
  b.restart();
  assert.equal(b.receive('ana',{...old,seq:100},'otra',['ana']),false);
  assert.equal(b.match.phase,'kickoff');
});

test('dos inicios sin poses convergen en ambos órdenes, incluso con relojes iguales', () => {
  for (const invert of [true,false]) for (const delta of [0,20]) {
    const a = new Session(new Match()), b = new Session(new Match());
    const ids = ['ana','zoe'];
    a.begin('ana'); b.begin('zoe'); b.round = a.round + delta;
    const x = a.state(), y = b.state();
    const deliveries = [() => a.receive('zoe',y,'ana',ids), () => b.receive('ana',x,'zoe',ids)];
    for (const deliver of invert ? deliveries.reverse() : deliveries) deliver();
    assert.equal(a.owner,'ana');
    assert.equal(b.owner,a.owner);
    assert.equal(b.match.me,null);
    assert.ok(a.join('zoe',b.command()));
    assert.ok(b.receive('ana',a.state(),'zoe',ids));
    assert.deepEqual(b.match.humans,ids);
    assert.equal(b.match.me.index,1);
    assert.equal(a.receive('zoe',y,'ana',ids),false);
  }
});

test('corte antes o después de entregar el tercer gol y el saque: solo se confirma lo recibido', () => {
  for (const goal of [true,false]) for (const delivered of [true,false]) {
    const a = new Session(new Match()), b = new Session(new Match()), ids = ['a','b'];
    a.begin('a'); a.match.setHumans(ids); a.match.place({ball:[0,0]}); a.match.score[0] = 2;
    const old = a.state();
    assert.ok(b.receive('a',old,'b',ids));
    a.match.place({ball:goal ? [10.5,0] : [1,7]}); a.match.check();
    assert.ok(a.changed());
    const update = a.state();
    assert.ok(a.pending);
    assert.ok(!a.ack('b',old));
    assert.ok(!a.ack('intruso',update));
    if (delivered) {
      assert.ok(b.receive('a',update,'b',ids));
      assert.ok(a.ack('b',b.command()));
      assert.ok(!a.pending);
      assert.ok(!b.receive('a',{...old,seq:update.seq+1},'b',ids));
    }
    b.reconcile(['b']);
    assert.equal(b.owner,'b');
    assert.equal(b.match.phase,delivered ? goal ? 'goal' : 'out' : 'play');
    if (!delivered) assert.ok(a.pending);
    else {
      run(b.match,goal ? 3.2 : 1.3,{ai:false});
      if (goal) assert.equal(b.match.winner,0);
      else assert.equal(b.match.freeFor,0);
    }
  }
});

test('admisión parcial: C nunca juega sin testigo y B conserva el relevo de dos', () => {
  for (const first of ['b','c']) {
    const [a,b,c] = Array.from({length:3}, () => new Session(new Match()));
    const ids = ['a','b','c'];
    a.begin('a'); a.match.setHumans(['a','b']);
    const old = a.state();
    assert.ok(b.receive('a',old,'b',ids) && c.receive('a',old,'c',ids));
    assert.ok(a.join('c',c.command()));
    const offer = a.state();
    const legacy = {...offer,ids:['a','b','c',null,null,null]};
    delete legacy.offer;
    assert.ok(!c.receive('a',legacy,'c',ids));
    const client = first==='b' ? b : c;
    assert.ok(client.receive('a',offer,first,ids));
    assert.equal(c.match.me,null);
    assert.deepEqual(b.match.humans,['a','b']);
    assert.ok(!a.admit('c',c.command()));
    b.reconcile(['b']); c.reconcile(['c']);
    assert.equal(b.owner,'b'); assert.equal(c.owner,null);
  }
});

test('admisión: si solo C recibe la plaza tras la reserva, B y C pueden reiniciar juntos', () => {
  for (const first of ['b','c']) {
    const [a,b,c] = Array.from({length:3}, () => new Session(new Match()));
    const ids = ['a','b','c'], both = ['b','c'];
    a.begin('a'); a.match.setHumans(['a','b']);
    const old = a.state();
    assert.ok(b.receive('a',old,'b',ids) && c.receive('a',old,'c',ids));
    assert.ok(a.join('c',c.command()));
    const offer = a.state();
    assert.ok(b.receive('a',offer,'b',ids));
    assert.ok(!a.admit('b',{...b.command(),seq:old.seq}));
    assert.ok(a.admit('b',b.command()));
    const grant = a.state();
    assert.ok(c.receive('a',grant,'c',ids)); assert.equal(c.match.me.index,2);
    assert.ok(b.receive('a',grant,'b',ids)); assert.deepEqual(b.match.humans,['a','b']);
    assert.ok(a.admit('c',c.command()));
    const active = a.state();
    if (first === 'c') assert.ok(c.receive('a',active,'c',ids));
    else assert.ok(b.receive('a',active,'b',ids));
    b.reconcile(['b']); c.reconcile(['c']);
    if (first === 'c') {
      assert.equal(b.owner,'b'); b.state();
      assert.ok(!b.collect('c',c.vote(both),both));
    }
    assert.ok(b.relay && c.relay);
    b.requestRestart(); c.requestRestart();
    b.collect('c',c.vote(both),both); c.collect('b',b.vote(both),both);
    assert.ok(b.collect('c',c.vote(both),both));
    assert.ok(c.receive('b',b.state(),'c',both));
    assert.ok(b.ack('c',c.command())); assert.ok(c.receive('b',b.state(),'c',both));
    assert.deepEqual(b.match.humans,['b','c']); assert.deepEqual(c.match.humans,b.match.humans);
    assert.equal(c.match.me.index,2); assert.equal(b.match.me.index,1);
  }
});

function tres(goal, recipients, confirmed = false) {
  const [a,b,c] = Array.from({length:3}, () => new Session(new Match()));
  const ids = ['a','b','c'];
  a.begin('a'); a.match.setHumans(ids); a.match.place({ball:[0,0]}); a.match.score[0] = 2;
  const old = a.state();
  for (const [s,id] of [[b,'b'],[c,'c']]) {
    assert.ok(s.receive('a',old,id,ids));
    assert.ok(a.ack(id,s.command()));
  }
  a.match.place({ball:goal ? [10.5,0] : [1,7]}); a.match.check();
  const update = a.state();
  for (const [s,id] of [[b,'b'],[c,'c']]) if (recipients.includes(id)) {
    assert.ok(s.receive('a',update,id,ids));
    if (confirmed) assert.ok(a.ack(id,s.command()));
  }
  if (confirmed && !a.pending) assert.ok(c.receive('a',a.state(),'c',ids));
  return {a,b,c,update};
}

test('tres clientes: al perder a A en una partición no nacen dos líderes; relevo antes y después del acuse', () => {
  for (const goal of [true,false]) for (const confirmed of [true,false]) {
    const {b,c,update} = tres(goal,'bc',confirmed), both = ['b','c'];
    b.reconcile(['b']); c.reconcile(['c']);
    assert.notEqual(b.owner,'b'); assert.notEqual(c.owner,'c');
    assert.ok(b.relay && c.relay);
    assert.ok(!b.vote(['b']) && !c.vote(['c']));
    assert.ok(!b.ack('c',update));
    assert.ok(!b.collect('x',c.vote(both),both));
    assert.ok(!b.collect('c',{...c.vote(both),round:update.round-1},both));
    b.collect('c',c.vote(both),both);
    assert.ok(b.relay, 'aún falta confirmar al sucesor');
    c.collect('b',b.vote(both),both);
    const accepted = c.vote(both);
    assert.ok(!b.collect('c',accepted,['b']));
    assert.ok(b.collect('c',accepted,both));
    assert.equal(b.owner,'b'); assert.ok(!b.relay);
    assert.ok(c.receive('b',b.state(),'c',both));
    assert.ok(!c.relay); assert.equal(c.owner,'b');
    c.reconcile(['c']);
    assert.ok(c.awaitCommit && c.owner === 'b', 'sin acuse final no hay otro relevo');
    assert.ok(!b.ack('c',update));
    assert.ok(b.ack('c',c.command()));
    assert.ok(c.receive('b',b.state(),'c',both));
    assert.ok(!c.awaitCommit);
    assert.equal(c.match.phase,goal ? 'goal' : 'out');
    assert.deepEqual(c.match.score,b.match.score);
    assert.ok(!c.receive('a',update,'c',['a',...both]));
  }
});

test('tres clientes: gol o saque solo en C impide el relevo hasta una nueva ronda explícita', () => {
  for (const goal of [true,false]) for (const confirmed of [true,false]) {
    const {b,c} = tres(goal,'c',confirmed), both = ['b','c'];
    b.reconcile(both); c.reconcile(both);
    assert.notEqual(b.owner,'b');
    const snapshot = c.match.pack();
    for (let i=0;i<4;i++) {
      b.collect('c',c.vote(both),both); c.collect('b',b.vote(both),both);
      assert.ok(b.relay && c.relay);
      assert.deepEqual(c.match.pack(),snapshot);
    }
    b.requestRestart(); b.collect('c',c.vote(both),both);
    assert.ok(b.relay);
    c.requestRestart(); b.collect('c',c.vote(both),both);
    c.collect('b',b.vote(both),both);
    assert.ok(b.collect('c',c.vote(both),both));
    assert.ok(c.receive('b',b.state(),'c',both));
    assert.deepEqual(c.match.score,[0,0]); assert.equal(c.match.phase,'kickoff');
  }
});

test('solo un puesto activo puede pedir otra ronda o patear con una secuencia reciente', () => {
  const a = new Session(new Match());
  a.begin('capitan');
  a.match.setHumans(['capitan','ana']);
  a.state();
  const d = a.command();
  assert.ok(!a.accept('externo', d));
  assert.ok(!a.accept('ana', {...d,owner:'otro'}));
  assert.ok(!a.accept('ana', {...d,seq:2}));
  assert.ok(a.accept('ana', d));
  assert.ok(!a.accept('ana', d));
  a.restart();
  a.state();
  assert.ok(!a.accept('ana', d));
});
