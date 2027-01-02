import * as T from 'three';
import { people } from '../../models/people.js';

// Único adaptador de poses. Las instancias se escriben en metros locales.
export function orientar() {
  const previo=new WeakMap();
  return (a,dt)=>{
    const meta=Math.atan2(a.dx,a.dz), antes=previo.get(a)??meta;
    const cambio=Math.atan2(Math.sin(meta-antes),Math.cos(meta-antes));
    const yaw=antes+cambio*(1-Math.exp(-dt*(12)));
    previo.set(a,yaw);
    return yaw;
  };
}
export async function vista(ctx) {
  const rumbo=orientar();
  const camera={position:new T.Vector3()}, player={}, {scene}=ctx;
  const local={scene,camera,player,gfx:ctx.gfx,quality:ctx.quality};
  const gente=await people(local,72);
  const mat=new T.MeshLambertMaterial(), raiz=new T.Object3D(), pieza=new T.Object3D(), color=new T.Color();
  function lote(g,n) {
    const m=new T.InstancedMesh(g,mat,n);
    m.frustumCulled=false; m.count=0; scene.add(m); return m;
  }
  const cajas=lote(new T.BoxGeometry(),288);
  function poner(m,c,x,y,z,w=1,h=1,d=1,rot=0) {
    if (m.count>=m.instanceMatrix.count) return;
    pieza.position.set(x,y,z); pieza.scale.set(w,h,d); pieza.rotation.x=rot;
    pieza.updateMatrix(); pieza.matrix.premultiply(raiz.matrix);
    m.setMatrixAt(m.count,pieza.matrix); m.setColorAt(m.count++,color.setHex(c));
  }
  const caja=(...args)=>poner(cajas,...args);
  return (vida,dt)=>{
    const {x:X,z:Z}=ctx.origen;
    camera.position.copy(ctx.camera.position); camera.position.x-=X; camera.position.z-=Z;
    player.x=ctx.player.x-X; player.z=ctx.player.z-Z;
    cajas.count=0;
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
    for(const m of [cajas]) if (m.visible=!!m.count) m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    gente.flush(dt);
  };
}
