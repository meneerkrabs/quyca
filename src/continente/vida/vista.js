import { oscuridad } from '../../noche.js';
import * as T from 'three';
import { vehicles } from '../../models/vehicles.js';
import { people } from '../../models/people.js';

const pinturas=[0xb53927,0xc3cbcf,0x245783,0x447060,0xf0e4d5];
// Único adaptador de poses. Las instancias se escriben en metros locales.
export function orientar() {
  const previo=new WeakMap();
  return (a,dt)=>{
    const meta=Math.atan2(a.dx,a.dz), antes=previo.get(a)??meta;
    const cambio=Math.atan2(Math.sin(meta-antes),Math.cos(meta-antes));
    const yaw=antes+cambio*(1-Math.exp(-dt*(a.edge?24:12)));
    previo.set(a,yaw);
    return yaw;
  };
}
export async function vista(ctx) {
  const rumbo=orientar();
  const camera={position:new T.Vector3()}, player={}, {scene}=ctx;
  const local={scene,camera,player,gfx:ctx.gfx,quality:ctx.quality};
  const flota=vehicles(local,32), gente=await people(local,100);
  const mat=new T.MeshLambertMaterial(), raiz=new T.Object3D(), pieza=new T.Object3D(), color=new T.Color();
  function lote(g,n) {
    const m=new T.InstancedMesh(g,mat,n);
    m.frustumCulled=false; m.count=0; scene.add(m); return m;
  }
  const cajas=lote(new T.BoxGeometry(),520), ruedas=lote(new T.TorusGeometry(.3,.036,5,16).rotateY(Math.PI/2),64);
  function poner(m,c,x,y,z,w=1,h=1,d=1,rot=0) {
    if (m.count>=m.instanceMatrix.count) return;
    pieza.position.set(x,y,z); pieza.scale.set(w,h,d); pieza.rotation.x=rot;
    pieza.updateMatrix(); pieza.matrix.premultiply(raiz.matrix);
    m.setMatrixAt(m.count,pieza.matrix); m.setColorAt(m.count++,color.setHex(c));
  }
  const caja=(...args)=>poner(cajas,...args);
  function especial(c) {
    const negro=0x232931, rojo=0xbd3521, amarillo=0xf4bf37;
    if (c.modelo==='bici') {
      for (const lado of [-1,1]) {
        poner(ruedas,negro,0,.34,lado*.62);
        caja(rojo,0,.54,lado*.34,.055,.06,.72,lado*.55);
      }
      caja(negro,0,.74,.52,.055,.8,.055,-.2);
      caja(negro,0,1.08,.45,.54,.05,.05);
      caja(rojo,0,.77,.16,.05,.05,.62);
      caja(negro,0,.67,-.09,.05,.6,.05,-.15);
      caja(negro,0,.95,-.15,.17,.06,.26);
    } else if (c.modelo==='camion') {
      caja(0xcacfd0,0,1.75,-.8,2.1,2.2,5.2);
      caja(negro,0,1.5,-3.42,.035,1.9,.04);
      for (const lado of [-1,1]) caja(rojo,.82*lado,.67,-3.43,.26,.1,.05);
    } else if (c.modelo==='chiva') {
      for (const lado of [-1,1]) for(let i=0;i<3;i++) caja([amarillo,0x1654ac,rojo][i],1.07*lado,.75+i*.15,0,.05,.14,6.5);
      caja(amarillo,0,2.91,0,2.2,.12,6.9);
    } else if (c.modelo==='willys') {
      caja(negro,0,1.74,-.65,1.74,.16,2.45);
      caja(negro,0,1,-2,.78,.78,.22);
    } else if (c.modelo==='motocarro') {
      caja(amarillo,0,1,-.7,1.5,1.3,1.27);
      caja(negro,0,1.74,0,1.54,.12,2.68);
    }
  }
  return (vida,dt)=>{
    const {x:X,z:Z}=ctx.origen, h=ctx.clock.hours;
    camera.position.copy(ctx.camera.position); camera.position.x-=X; camera.position.z-=Z;
    player.x=ctx.player.x-X; player.z=ctx.player.z-Z;
    cajas.count=ruedas.count=0;
    for(const c of vida.cars) {
      const x=c.x-X,z=c.z-Z,y=c.y+.12,yaw=rumbo(c,dt);
      const pitch=c.pitch??-Math.atan2((c.edge.y1-c.edge.y0)||0,c.edge.length);
      const kind=c.modelo==='willys'?'pickup':c.kind;
      if(c.modelo!=='bici') flota.add({id:c.id,kind,x,y,z,yaw,pitch,roll:c.inclinacion,steer:c.volante,
        speed:c.speed,night:oscuridad(h),paint:pinturas[c.id%5]});
      raiz.position.set(x,y,z); raiz.rotation.set(pitch,yaw,0,'YXZ'); raiz.updateMatrix();
      especial(c);
      if (c.r<.6) gente.add({id:'r'+c.id,look:c.id+23,x,y:y+.87,z,yaw,clip:c.fall?'fall':'ride',helmet:c.helmet,
        pedal:c.modelo==='bici'?(c.pedal=(c.pedal??0)+dt*c.speed*2):undefined});
    }
    for(const a of vida.peatones) {
      const x=a.x-X,z=a.z-Z,y=a.y+(a.e.road.cotas?0:.055),yaw=rumbo(a,dt),speed=Math.hypot(a.vx,a.vz);
      gente.add({id:a.id,look:a.look,x,y,z,yaw,speed,phase:a.phase,abrigo:y>2000,
        talla:.94+(a.look%13)*.01,complexion:.9+((a.look>>>5)%24)*.01,
        shirt:y>2000?[0x294158,0x723f39,0x3a4d51,0x914334,0xba914e,0x435849,0xabafa9,0x723759][(a.look>>>8)%8]:undefined,
        clip:speed>2.4?'run':speed>.02?'walk':a.wave?'wave':'idle'});
      if(a.accion==='vender') {
        raiz.position.set(x,y,z); raiz.rotation.set(0,yaw,0); raiz.updateMatrix();
        caja(0x935f35,0,.88,.37,.61,.13,.34);
        for (let i=-1;i<=1;i++) caja(i?0xf5a425:0x83b336,i*.16,1,.37,.13,.12,.15);
      }
    }
    for(const m of [cajas,ruedas]) if (m.visible=!!m.count) m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    flota.flush(dt); gente.flush(dt);
  };
}