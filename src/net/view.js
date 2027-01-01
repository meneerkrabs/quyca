import { people } from '../models/people.js';
import { vehicles } from '../models/vehicles.js';

// Hoogte van de heup boven de oorsprong van een zittend mens.
const HIP = { ride:.53, drive:.47 };
export function view(ctx) {
  const {THREE:T,scene,clock} = ctx;
  const labels = new Map(), fleet = vehicles(ctx,20);
  let crowd, last = performance.now();
  people(ctx,20).then(value => { crowd = value; });
  const color = new T.Color();
  function tag(name, tint) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const g = canvas.getContext('2d');
    g.fillStyle = '#071e30dd'; g.fillRect(0,0,512,96);
    g.fillStyle = tint; g.fillRect(0,0,512,9);
    g.fillStyle = 'white'; g.font = 'bold 46px system-ui'; g.textAlign = 'center'; g.fillText(name,256,68,486);
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(new T.SpriteMaterial({map}));
    sprite.scale.set(3.2,.6,1); scene.add(sprite);
    return sprite;
  }
  return () => {
    const peers=ctx.net.publico?ctx.visitantes:ctx.peers;
    for (const [id,s] of labels) if (!peers.has(id)) {
      scene.remove(s); s.material.map.dispose(); s.material.dispose(); labels.delete(id);
    }
    for (const [id,p] of peers) {
      // Quien baila lo dibuja siempre esta vista, con el paso del ritmo si el módulo de baile lo
      // conoce (peerStep): así un espectador también lo ve y nadie queda dibujado dos veces.
      if (!labels.has(id)) {
        p.color = `hsl(${Array.from(id).reduce((v,c) => (v*31+c.charCodeAt(0))%360,0)},82%,62%)`;
        const s = tag(p.name,p.color); s.userData.tint = p.color; s.userData.look = Array.from(id).reduce((v,c) => (v*33+c.charCodeAt(0))%997,0); labels.set(id,s);
      }
      const s = labels.get(id); p.color = s.userData.tint;
      s.visible = !ctx.interiors?.visiting(id);
      if (!s.visible || id === ctx.driver) continue;
      s.position.set(p.x,p.y+2.65,p.z);
      if(ctx.net.publico) {
        // Una etiqueta próxima nunca ocupa la pantalla ni tapa al conductor.
        const d=ctx.camera.position.distanceTo(s.position);
        s.visible=d>2 && d<90;
        const escala=Math.min(1,d*.12);
        s.scale.set(2*escala,.375*escala,1);
        if(d<1.5 || d>400) continue;
      }
      const yaw = p.yaw + Math.PI, look = s.userData.look, speed = Math.abs(p.speed);
      if (p.mode === 'voertuig') {
        const seat = fleet.seats(p.vehicle)[0], bike = seat.clip === 'ride';
        const u = Math.sin(yaw), v = Math.cos(yaw);
        fleet.add({id,kind:p.vehicle,x:p.x,y:p.y,z:p.z,yaw,speed:p.speed,
          paint:color.set(p.color).getHex(),night:clock.hours >= 18 || clock.hours < 6});
        crowd?.add({id,x:p.x+seat.x*v+seat.z*u,y:p.y+seat.y-HIP[seat.clip],z:p.z-seat.x*u+seat.z*v,
          yaw,look,shirt:p.color,helmet:bike,clip:seat.clip});
      } else crowd?.add({id,x:p.x,y:p.y,z:p.z,yaw,look,shirt:p.color,speed,
        clip:p.mode === 'buszit' ? 'sit' : p.mode === 'baile' ? (ctx.baile?.peerStep(id)?.clip ?? 'idle') : speed > 2.6 ? 'run' : speed > .03 ? 'walk' : 'idle',
        tempo:ctx.baile?.peerStep(id)?.tempo});
    }
    const t = performance.now(), dt = Math.min(.1,(t-last)/1000); last = t;
    crowd?.flush(dt); fleet.flush(dt);
  };
}
