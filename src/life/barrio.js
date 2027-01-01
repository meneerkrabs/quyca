import { shops, openAt } from '../interiors/rules.js';
import { bags, drift, exhaust, near, reserved } from './calle.js';
import { mix } from './radios.js';
import { model } from './access.js';

export function barrio(ctx,{sites,homes},stores=shops) {
  const {clock,player,world,weather,THREE:T}=ctx;
  const smoke=[],limit=ctx.quality==='laag'?6:14;
  const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(.5),
    new T.MeshBasicMaterial({color:0x151720,transparent:true,opacity:.27,depthWrite:false}),limit);
  clouds.name='life:humo'; clouds.count=0; clouds.frustumCulled=false; ctx.scene.add(clouds);
  const puff=new T.Object3D();
  let time=0,next=0;
  const damage=p=>sites.find(h=>near(h,p,.71)&&!reserved(ctx,h,3));
  const sources=()=>reserved(ctx,player)?[]:homes.filter(h=>near(h,player,32)&&!reserved(ctx,h,3))
    .map(h=>mix(h,player,clock)).filter(Boolean).sort((a,b)=>b.gain-a.gain).slice(0,2);
  function update(dt,cars,actors) {
    time+=dt;
    for(const c of cars) {
      if(model(c)!=='pickup') continue;
      const speed=Math.hypot(c.vx,c.vz),acc=(speed-(c.lastSpeed??0))/dt;
      c.lastSpeed=speed;
      c.collecting=clock.hours>=6 && clock.hours<9;
      if(c.collecting) for(const h of sites) {
        if(h.pile && near(c,h.pile,h.w+1.4) && !reserved(ctx,h.pile,2)) h.collected=clock.day;
      }
      if(!near(c,player,75) || reserved(ctx,c,5)) continue;
      const grade=world.height(c.x+c.dx,c.z+c.dz)-world.height(c.x,c.z);
      const load=c.collecting?1:.5+(c.id%3)*.2;
      const force=exhaust(c.id,load,acc+Math.max(0,grade)*speed);
      c.cool=Math.max(0,(c.cool??0)-dt);
      if(force && !c.cool && smoke.length<limit) {
        c.cool=.16;
        smoke.push({x:c.x-c.dx*2.15,z:c.z-c.dz*2.15,age:0,force});
      }
    }
    clouds.count=0;
    for(let i=smoke.length-1;i>=0;i--) {
      const p=smoke[i]; drift(p,weather,dt);
      if(p.age>1.8 || !near(p,player,85) || reserved(ctx,p,1)) {smoke.splice(i,1);continue;}
      puff.position.set(p.x,world.height(p.x,p.z)+.49+p.age*.75,p.z);
      puff.scale.setScalar((.4+p.force)*Math.sin(p.age*1.72)); puff.updateMatrix();
      clouds.setMatrixAt(clouds.count++,puff.matrix);
      if(time>next && actors.some(a=>a.kind==='mens'&&near(a,p,3))) {
        ctx.bus.emit('notify',{text:ctx.t('Iemand hoest','Alguien tose')}); next=time+9;
      }
    }
    if(clouds.count) clouds.instanceMatrix.needsUpdate=true;
    const neighbors=[];
    for(const shop of stores) {
      if(!shop.puerta || shop.lodging || !openAt(shop,clock)) continue;
      const [x,z,yaw]=shop.puerta,dx=Math.sin(yaw),dz=Math.cos(yaw);
      if(z>-4150 || !near(player,{x,z},50) || reserved(ctx,{x,z},4)) continue;
      const before=neighbors.length;
      for(const s of [-1,1]) {
        const a={kind:'mens',id:'calle'+shop.id+(s+1),phase:s+1,x:x+dx*1.15+s*.88*dz,z:z+dz*1.15-s*.88*dx,
          dx:-s*dz,dz:s*dx,wave:Math.sin(time*1.6)*s>.45};
        if(ctx.drive?.space.wall(a.x,a.z,.3)) continue;
        neighbors.push(a);
      }
      if(time>next && !player.busy && near(player,{x,z},8) && neighbors.length-before===2) {
        ctx.bus.emit('notify',{text:near(player,{x,z},4)?'¡Buenas! ¿Cómo va todo?':'¿Nos vemos en la playa? ¡De una!'});
        next=time+15;
      }
    }
    return neighbors;
  }
  // Reutilizar los lotes de vida. No añadir una malla por objeto.
  function draw(root,box,gem) {
    for(const h of sites) {
      if(!near(player,h,135) || reserved(ctx,h,3)) continue;
      const {x,z,dx,dz,w,pile}=h;
      root.rotation.set(0,Math.atan2(dx,dz),0);
      root.position.set(x,world.height(x,z)+.08+w*.008,z); root.updateMatrix();
      if(h.type===2) {
        box(0x42424b,0,0,0,1.14,.017,1.34);
        box(0x696970,0,.012,0,1.03,.016,1.25);
      } else {
        gem(0x343338,0,0,0,1.58,.028,1.38);
        if(h.type===0) {
          gem(weather.wet>.15||weather.rain>.15?0x599bb8:0x211c22,.05,.016,0,1.24,.027,1.09);
          gem(0x534b47,-.6,.02,.4,.32,.065,.27);
        } else {
          gem(0x595860,0,.018,0,1.15,.023,1.1);
          for(let i=-1;i<=1;i++) box(0x24232a,i*.19,.033,0,.06,.01,.58);
        }
      }
      if(!pile || reserved(ctx,pile,2)) continue;
      root.position.set(pile.x,world.height(pile.x,pile.z)+.04,pile.z); root.updateMatrix();
      if(bags(h,clock)) for(let j=0;j<=h.seed%3;j++) {
        gem(j===1?0x3e6255:0x252535,0,.27,j*.46,.61,.62,.56);
        gem(0x252535,.02,.59,j*.46,.16,.13,.15);
      }
      if(clock.hours>=11 || bags(h,clock)) {
        box(0xffedcd,.59,.08,-.32,.19,.012,.27,.12);
        gem(0xf99760,.64,.14,-.7,.12,.19,.12);
      }
    }
  }
  return {damage,sources,update,draw,clouds};
}
