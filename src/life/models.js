import { oscuridad } from '../noche.js';
import { model } from './access.js';
import { people } from '../models/people.js';
import { vehicles } from '../models/vehicles.js';
import { animals } from '../models/animals.js';
// Modellen in meters, lokale neus naar +Z. Eén instanced buffer per grondvorm.
const ink=0x232132, glass=0x32637b, cream=0xffefd0, gold=0xffac15;
const shirts=[0xf44b44,0x10b5ad,0xffad22,0x436bd7];
const sides=[-1,1];
// Hoogte van de heup boven de oorsprong van een zittend mens.
const HIP={ride:.53,drive:.47};
export function models(ctx) {
  const {THREE:T,scene,world,clock}=ctx;
  const fleet=vehicles(ctx,ctx.quality==='laag'?15:40);
  const mat=new T.MeshLambertMaterial(), root=new T.Object3D(), piece=new T.Object3D(), color=new T.Color();
  const batches=[];
  function batch(geometry,n) {
    const mesh=new T.InstancedMesh(geometry,mat,n);
    mesh.name='life:'+geometry.type; mesh.frustumCulled=false; mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); batches.push(mesh); scene.add(mesh);
    return (tint,x,y,z,w,h,d,rx=0,rz=0)=>{
      piece.position.set(x,y,z); piece.scale.set(w,h,d); piece.rotation.set(rx,0,rz); piece.updateMatrix();
      piece.matrix.premultiply(root.matrix);
      mesh.setMatrixAt(mesh.count,piece.matrix); mesh.setColorAt(mesh.count++,color.setHex(tint));
    };
  }
  const box=batch(new T.BoxGeometry(),4096), gem=batch(new T.IcosahedronGeometry(.5),2048);
  let crowd;
  people(ctx,192).then(value=>{crowd=value;});
  function human(a,t,ride=false,seat=0) {
    if(!crowd) return;
    const e=root.matrix.elements, speed=Math.hypot(a.vx||0,a.vz||0);
    const bike=ride && a.r<.6, falling=a.fall>0;
    if(a.sit) box(a.home.beach?0x268b99:0x906042,0,.18,0,.48,.35,.43);
    const look=(parseInt(String(a.id).replace(/\D/g,''),10)||0)+seat*7+12;
    crowd.add({id:ride?`r${a.id}:${seat}`:a.id,beach:a.home?.beach,look:a.home?.beach?(look&~3)+(look%2):look,
      x:e[12], y:falling?world.height(a.x,a.z)+.16:e[13], z:e[14], yaw:Math.atan2(a.dx,a.dz),
      helmet:bike && a.helmet && seat===0,phase:a.phase,speed,
      clip:falling?'fall':ride?(bike?'ride':'drive'):a.sit?'sit':a.wave?'wave':speed>2.4?'run':speed>.03?'walk':'idle'});
  }
  const offset=new T.Matrix4(), frame=new T.Matrix4();
  function drawCar(c,t) {
    const kind=model(c);
    const bike=c.r<.6, seats=fleet.seats(kind);
    const hours=clock?.hours??12;
    fleet.add({id:c.id,kind,x:c.x,y:root.position.y,z:c.z,yaw:root.rotation.y,roll:root.rotation.z,
      steer:c.volante,speed:c.speed??Math.hypot(c.vx,c.vz),night:oscuridad(hours),
      paint:kind==='bus'?0x09a992:shirts[c.id%4]});
    if(c.cortesia>0 && time%.5<.25) for(const s of sides)
      box(cream,s*c.r*.7,.65,c.end+c.r,.25,.13,.12);
    if((c.dwell>0 || c.giro) && time%.8<.42) for(const s of sides) if(c.dwell || c.giro===s) for(const d of sides)
      box(gold,s*c.r*.83,.62,d*(c.end+c.r),.18,.12,.09);
    if(bike) {
      if(c.armHelmet) {
        gem(cream,.39,1.16,.31,.43,.42,.43);
        box(glass,.4,1.17,.49,.32,.13,.08);
        box(ink,.34,1.34,.32,.055,.22,.055);
      }
      if(c.groceries) {
        box(0xc78e4a,-.36,.82,.22,.32,.42,.35);
        for(const s of sides) {
          box(cream,-.36,1.1,.22+s*.1,.035,.25,.04,-s*.5);
          gem(s>0?gold:0x70ab36,-.38,1.04,.22+s*.08,.19,.21,.18);
        }
      }
    }
    frame.copy(root.matrix);
    for(let seat=0;seat<=(bike?c.passengers??0:0);seat++) {
      const {x,y,z,clip}=seats[seat];
      root.matrix.multiplyMatrices(frame,offset.makeTranslation(x,y-HIP[clip],z));
      human(c,t,true,seat);
    }
  }
  const fauna=animals(ctx,256);
  let time=0;
  return (dt,cars,actors)=>{
    time+=dt;
    for(const b of batches) b.count=0;
    for(const q of ctx.cruces??[]) {
      if(!q.marked || (ctx.player.x-q.x)**2+(ctx.player.z-q.z)**2>130**2) continue;
      root.rotation.set(0,Math.atan2(q.dx,q.dz),0);
      for(let i=0;i<Math.floor(q.road.width/.8);i++) {
        const d=.5+i*.8-q.road.width/2,x=q.x-d*q.dz,z=q.z+d*q.dx;
        root.position.set(x,world.height(x,z)+.145,z); root.updateMatrix();
        box(i%3?0xded7bd:0xaaa99b,0,0,-.62,.39,.014,1.15);
        box(0xc9c6b8,0,0,.58,.37,.014,i%3?1.04:.79);
      }
    }
    for(const group of [cars,actors]) for(const a of group) {
      const t=time+(a.phase||0), car=group===cars;
      const lift=car?.15:.025;
      const y=a.air?14+6*Math.sin(t*.17):a.water?.06:world.height(a.x,a.z)+lift;
      root.position.set(a.x,y+(a.jump?.58*Math.sin(a.jump*Math.PI/.55):0),a.z);
      root.rotation.set(0,Math.atan2(a.dx,a.dz),a.inclinacion||0,'YXZ'); root.updateMatrix();
      if(!car && a.kind!=='mens') { fauna.add(a,root.position.y); continue; }
      if(a.fall>0) {
        const lean=Math.min(1,(2.5-a.fall)/.38,a.fall/.68);
        root.rotation.z=1.38*lean; root.position.y+=.22*lean; root.updateMatrix();
      }
      if(car) drawCar(a,t);
      else human(a,t);
    }
    crowd?.flush(dt);
    fleet.flush(dt);
    fauna.flush(dt);
    for(const b of batches) if(b.count) { b.instanceMatrix.needsUpdate=true; b.instanceColor.needsUpdate=true; }
  };
}