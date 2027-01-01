import { language } from '../language.js';
import { makeContext } from '../context.js';
import { create } from '../modules/net.js';

const q = new URLSearchParams(location.search);
const ctx = makeContext({ roads:[{kind:'trunk',line:Array(4).fill([200,150])}], height:()=>0 },
  { test:q.has('test'), lang:language(q,navigator.language) });
ctx.setLang(ctx.lang);
document.documentElement.lang=ctx.lang;
const net = create(ctx), canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const move = (x,z) => Object.assign(ctx.player,{x,z});
canvas.addEventListener('pointermove', e => move(e.offsetX,e.offsetY));
const lab = { ctx, net, move, messages:[], paused:false };
if (ctx.test) {
  window.lab = lab;
  ctx.life = { snapshot:() => [[1,3,Math.round(ctx.player.x*100),15000,0,0,0]], apply:s => { lab.traffic = s[0]?.[2]; } };
  ctx.bus.on('net:msg', msg => lab.messages.push(msg));
}
function draw() {
  if (!lab.paused) net.update?.();
  g.clearRect(0,0,canvas.width,canvas.height);
  for (const p of [ctx.player,...ctx.peers.values(),...ctx.visitantes.values()]) {
    g.fillStyle = p.color || '#d99a1c'; g.beginPath(); g.arc(p.x,p.z,9,0,7); g.fill();
    if (p.name) g.fillText(p.name,p.x,p.z-12);
  }
  requestAnimationFrame(draw);
}
draw();