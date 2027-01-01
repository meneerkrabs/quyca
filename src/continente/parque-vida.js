import * as T from 'three';
import { people } from '../models/people.js';

export function afluencia(dia,hora) {
  if(hora<5||hora>=19) return 0;
  return dia===0||dia===6 ? (hora>=9?150:70) : hora<9?54:35;
}
export function recorrido(p) {
  const tramos=[];
  let total=0;
  for(let i=1;i<p.length;i++) {
    const [x,z]=p[i-1], u=p[i][0]-x, v=p[i][1]-z, l=Math.hypot(u,v);
    if(l) tramos.push({x,z,u,v,l,inicio:total,yaw:Math.atan2(u,v)});
    total+=l;
  }
  function posicion(m) {
    const r=m%(2*total), vuelta=r>total, t=vuelta?2*total-r:r;
    const a=tramos.find(e=>e.inicio+e.l>=t)??tramos.at(-1);
    const f=(t-a.inicio)/a.l;
    return {x:a.x+a.u*f,z:a.z+a.v*f,yaw:a.yaw+(vuelta?Math.PI:0)};
  }
  posicion.largo=total;
  return posicion;
}

export function vida(a,grupo,ctx) {
  const escena=new T.Group(), player={}, camera={position:player};
  grupo.add(escena);
  const [X,Z]=a.d.origen, y=a.suelo+.078;
  let gente, retirado=false, t=0;
  function liberar() {
    escena.traverse(m=>{m.geometry?.dispose();m.material?.dispose();m.customDepthMaterial?.dispose();if(m.isInstancedMesh)m.dispose();});
    escena.removeFromParent();
  }
  if(typeof window!=='undefined') people({scene:escena,camera,player,quality:ctx.calidad,gfx:ctx.gfx},96).then(g=>{
    if(retirado) liberar(); else gente=g;
  });
  const rutas=a.d.senda.filter(e=>e[1].length>20 && e[6]!=='service').map(e=>recorrido(e[1]));
  const paseo=recorrido(a.d.senda.find(e=>e[0]===61758927)[1]);
  const forma=new T.Object3D(), color=new T.Color();
  function lote(g,n) {
    const m=new T.InstancedMesh(g,new T.MeshLambertMaterial(),n);
    m.frustumCulled=false;
    grupo.add(m);
    return m;
  }
  const piezas=lote(new T.BoxGeometry(),650), ruedas=lote(new T.TorusGeometry(.335,.026,5,18).rotateY(Math.PI/2),96);
  function pieza(m,x,h,z,ancho,alto,largo,c,yaw=0,angulo=0) {
    forma.position.set(x,h,z);
    forma.rotation.set(angulo,yaw,0,'YXZ');
    forma.scale.set(ancho,alto,largo);
    forma.updateMatrix();
    m.setMatrixAt(m.count,forma.matrix);
    m.setColorAt(m.count++,color.setHex(c));
  }
  function bici(x,z,yaw) {
    const u=Math.sin(yaw),v=Math.cos(yaw);
    for(const f of [-.55,.55]) {
      pieza(ruedas,x+u*f,y+.34,z+v*f,1,1,1,0x282729,yaw);
      pieza(piezas,x+u*f*.77,y+.55,z+v*f*.77,.045,.63,.055,0xcc422a,yaw,-Math.sign(f)*.49);
    }
    pieza(piezas,x,y+.62,z,.06,.07,.82,0xcf4631,yaw);
    pieza(piezas,x+.34*u,y+.91,z+.34*v,.52,.05,.05,0x262527,yaw);
  }
  function perro(x,z,yaw) {
    const u=Math.sin(yaw),v=Math.cos(yaw);
    pieza(piezas,x,y+.34,z,.22,.26,.56,0x995c35,yaw);
    pieza(piezas,x+u*.32,y+.53,z+v*.32,.21,.24,.26,0x5c3924,yaw);
    for(const f of [-.2,.2]) for(const l of [-.08,.08]) pieza(piezas,x+u*f+v*l,y+.14,z+v*f-u*l,.065,.27,.07,0x69422a,yaw);
  }
  return {
    actualizar(dt) {
      if(!gente)return;
      t+=dt;
      player.x=ctx.player.x-X; player.z=ctx.player.z-Z;
      piezas.count=ruedas.count=0;
      const n=afluencia(ctx.clock.day,ctx.clock.hours);
      for(let i=0;i<n;i++) {
        const ciclista=i%7===2, familia=i%5===1, ruta=i%3===0?paseo:rutas[i%rutas.length];
        const velocidad=ciclista?4.7:familia||i%4===1?1.25:2.85;
        const {x,z,yaw}=ruta((i*.61803399%1)*ruta.largo+t*velocidad);
        if(Math.hypot(x-player.x,z-player.z)>185 || a.contacto(x+X,z+Z,.18))continue;
        gente.add({id:i,x,z,y:y+(ciclista?.32:0),yaw,look:30+i,clip:ciclista?'ride':velocidad>2?'run':'walk',speed:velocidad});
        if(ciclista) bici(x,z,yaw);
        else if(familia) gente.add({id:500+i,x:x+.6*Math.cos(yaw),z:z-.6*Math.sin(yaw),y,yaw,look:41,clip:'walk',speed:velocidad});
        else if(i%9===0) perro(x+.6*Math.cos(yaw),z-.6*Math.sin(yaw),yaw);
      }
      for(const [x,z] of a.ventas) if(n) {
        gente.add({x,z:z+.75,y,yaw:Math.PI,look:57,clip:'idle'});
        pieza(piezas,x,y+.53,z,1.42,1,.72,0xca5731);
        pieza(piezas,x,y+1.07,z,1.56,.09,.8,0xe3ded4);
        for(let i=0;i<4;i++) pieza(piezas,x-.54+.18*i,y+1.15,z,.15,.085,.19,0xe4ae51);
        pieza(piezas,x,y+1.56,z,.055,1.3,.055,0x434444);
        for(let i=-2;i<=2;i++) pieza(piezas,x+i*.36,y+2.2,z,.36,.12,1.42,i%2?0xffcf44:0xf0eee1);
      }
      for(let i=0;i<16;i++) {
        const x=66+Math.sin(t*.12+i*2.23)*6,z=-35+Math.cos(t*.12+i*1.17)*7,h=a.nivel+.065;
        pieza(piezas,x,h,z,.19,.14,.34,0x373d37,i);
        pieza(piezas,x+.12*Math.sin(i),h+.13,z+.12*Math.cos(i),.11,.13,.13,0x282a29,i);
      }
      if(ctx.player.bici) bici(player.x,player.z,ctx.player.yaw+Math.PI);
      gente.flush(dt);
      for(const m of [piezas,ruedas]) {
        m.instanceMatrix.needsUpdate=true;
        if(m.instanceColor)m.instanceColor.needsUpdate=true;
      }
    },
    dispose(){retirado=true;liberar();},
  };
}