import * as THREE from 'three';
import { loadWorld } from './world.js';
import { makeContext } from './context.js';
import * as terrain from './modules/terrain.js';
import * as roads from './modules/roads.js';
import * as buildings from './modules/buildings.js';
import * as nature from './modules/nature.js';
import * as drive from './modules/drive.js';
import * as life from './modules/life.js';
import * as water from './modules/water.js';
import * as net from './modules/net.js';
import * as game from './modules/game.js';

const q = new URLSearchParams(location.search), test = q.has('test');
const status = document.querySelector('#laden');
try {
  const world = await loadWorld();
  const mobile = matchMedia('(pointer: coarse)').matches;
  const ctx = makeContext(world, { quality: q.get('kwaliteit') || (mobile ? 'laag' : 'hoog'), lang: q.get('taal') || 'nl', test });
  if (q.get('taal') === 'es') ctx.setLang('es');
  const gl = (ctx.renderer = new THREE.WebGLRenderer({ antialias: ctx.quality === 'hoog', logarithmicDepthBuffer: true }));
  gl.setPixelRatio(Math.min(devicePixelRatio, ctx.quality === 'hoog' ? 2 : 1.25));
  document.querySelector('#wereld').append(gl.domElement);
  const fit = () => { ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); gl.setSize(innerWidth, innerHeight); };
  addEventListener('resize', fit); fit();

  // Volgorde telt: rijden zet de speler, daarna volgen wereld, verkeer, netwerk en spel.
  const running = [], errors = [];
  for (const [name, m] of Object.entries({ terrain, roads, buildings, nature, drive, life, water, net, game })) {
    status.textContent = `${ctx.t('Laden', 'Cargando')}: ${name}`;
    try { running.push([name, await m.create(ctx)]); } catch (e) { errors.push(`${name}: ${e.message}`); console.error(name, e); }
  }
  let last = performance.now(), frames = 0;
  const step = (dt) => {
    ctx.clock.hours += (dt * ctx.clock.rate) / 3600;
    if (ctx.clock.hours >= 24) { ctx.clock.hours -= 24; ctx.clock.day++; }
    for (const [name, m] of running) try { m?.update?.(dt); } catch (e) { if (errors.length < 20) { errors.push(`${name}: ${e.message}`); console.error(name, e); } }
  };
  gl.setAnimationLoop((t) => { const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; step(dt); gl.render(ctx.scene, ctx.camera); frames++; });
  status.remove();
  window.quyca = { ctx, step, errors, modules: Object.fromEntries(running), get frames() { return frames; }, get info() { return { calls: gl.info.render.calls, triangles: gl.info.render.triangles }; } };
} catch (e) { status.textContent = `Laden mislukt: ${e.message}`; console.error(e); }
