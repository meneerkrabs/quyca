import { join } from '../net.js';

const q = new URLSearchParams(location.hash.slice(1));
const world = q.get('wereld') || 'proef';
const password = q.get('sleutel') || undefined;
const others = new Map();
const status = document.querySelector('#status');
const canvas = document.querySelector('canvas');
const g = canvas.getContext('2d');
const me = { x: 200 + Math.random() * 200, y: 0, z: 150 + Math.random() * 100, yaw: 0 };

function draw() {
  g.clearRect(0, 0, canvas.width, canvas.height);
  const dot = (p, c) => { g.fillStyle = c; g.beginPath(); g.arc(p.x, p.z, 9, 0, 7); g.fill(); };
  for (const p of others.values()) dot(p, '#2b7a78');
  dot(me, '#d99a1c');
  status.textContent = `Andere spelers: ${others.size}`;
}

const net = join({
  world, password,
  onPose: (id, p) => { others.set(id, p); draw(); },
  onLeave: (id) => { others.delete(id); draw(); },
  onError: (e) => console.warn('p2p', e?.code ?? e),
});
const move = (x, z) => { me.x = x; me.z = z; net.move(me); draw(); };
canvas.addEventListener('pointermove', (e) => move(e.offsetX, e.offsetY));
move(me.x, me.z);
window.lab = { move, others };
