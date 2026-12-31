import * as THREE from 'three';
import { loadWorld } from './world.js';
import { makeContext } from './context.js';
import * as terrain from './modules/terrain.js';
import * as roads from './modules/roads.js';
import * as buildings from './modules/buildings.js';
import * as nature from './modules/nature.js';
import * as props from './modules/props.js';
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
  const ctx = makeContext(world, { quality: q.get('kwaliteit') || (mobile ? 'laag' : 'hoog'), lang: q.get('taal') || (test || navigator.language.startsWith('nl') ? 'nl' : 'es'), test });
  ctx.setLang(ctx.lang === 'es' ? 'es' : 'nl');
  const sources = document.querySelector('#bronnen'), label = sources.firstElementChild;
  const name = () => { document.documentElement.lang = ctx.lang; label.textContent = ctx.t('Bronnen', 'Fuentes'); };
  ctx.bus.on('lang', name); name();
  // Geef de focus terug, anders klapt de spatiebalk de lijst open tijdens het rijden.
  sources.addEventListener('toggle', () => label.blur());
  const gl = (ctx.renderer = new THREE.WebGLRenderer({ antialias: ctx.quality === 'hoog', logarithmicDepthBuffer: true }));
  gl.setPixelRatio(Math.min(devicePixelRatio, ctx.quality === 'hoog' ? 2 : 1.25));
  document.querySelector('#wereld').append(gl.domElement);
  const fit = () => { ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); gl.setSize(innerWidth, innerHeight); };
  addEventListener('resize', fit); fit();

  // Volgorde telt: rijden zet de speler, daarna volgen wereld, verkeer, netwerk en spel.
  const running = [], errors = [];
  for (const [name, m] of Object.entries({ terrain, roads, buildings, nature, props, drive, life, water, net, game })) {
    status.textContent = `${ctx.t('Laden', 'Cargando')}: ${name}`;
    try {
      const made = await m.create(ctx);
      running.push([name, made]);
      if (name === 'nature') ctx.trunks = made.trunks;
      if (name === 'life') ctx.life = made;
    } catch (e) { errors.push(`${name}: ${e.message}`); console.error(name, e); }
  }
  // Gebouwen en wegen veranderen niet meer: na het uploaden is de kopie in de browser overbodig.
  const drop = function () { this.array = null; };
  ctx.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.userData.static) return;
    o.geometry.computeBoundingSphere();
    for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) a?.onUpload(drop);
  });
  // Zonder die kopie kan een verloren WebGL-context niet worden hersteld; de voortgang is bewaard.
  gl.domElement.addEventListener('webglcontextlost', () => {
    const again = () => { if (!document.hidden) location.reload(); };
    document.addEventListener('visibilitychange', again); again();
  });
  let last = performance.now(), frames = 0;
  const step = (dt) => {
    // Alleen spelen mag stilstaan; met anderen loopt de wereld door.
    const paused = ctx.paused && !ctx.peers.size;
    ctx.clock.hours += (dt * ctx.clock.rate) / 3600;
    if (ctx.clock.hours >= 24) { ctx.clock.hours -= 24; ctx.clock.day++; }
    for (const [name, m] of running) if (!paused || !['drive', 'life', 'water'].includes(name)) try { m?.update?.(dt); } catch (e) { if (errors.length < 20) { errors.push(`${name}: ${e.message}`); console.error(name, e); } }
  };
  gl.setAnimationLoop((t) => { const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; step(dt); gl.render(ctx.scene, ctx.camera); frames++; });
  status.remove();
  window.quyca = { ctx, step, errors, modules: Object.fromEntries(running), get frames() { return frames; }, get info() { return { calls: gl.info.render.calls, triangles: gl.info.render.triangles }; } };
} catch (e) { status.textContent = `Laden mislukt: ${e.message}`; console.error(e); }
