import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const {page,close,errors}=await open({query:'test&kwaliteit=laag'});
try {
  const rows=await page.evaluate(()=>{
    const {ctx,modules}=quyca,{drive,player:p,world,bus}=ctx;
    ctx.renderer.setAnimationLoop(null);
    const models=['auto','motor','golfkar','pickup','scooter','suv','golfkar-lang'];
    const roads=world.roads.filter(r=>['trunk','tertiary','residential','unclassified'].includes(r.kind) && r.name)
      .sort((a,b)=>b.line.length-a.line.length);
    const rows=[];
    let message,hit;
    bus.on('notify',e=>message=e.text);
    bus.on('hit',e=>hit=e.kind);
    for(let i=0;i<40;i++) {
      const road=i<16?roads[0]:roads[1+(i-16)%12];
      const line=road.line.slice();
      if(road.oneway===-1 || (!road.oneway && (i<16?i%2:i>=28))) line.reverse();
      const start=i<16?Math.floor((line.length-28)*((i*7)%16)/16):0;
      const [a,b]=line.slice(start),yaw=Math.atan2(a[0]-b[0],a[1]-b[1]);
      const offset=road.oneway?0:road.width/4;
      const x=a[0]+offset*Math.cos(yaw),z=a[1]-offset*Math.sin(yaw);
      let length=0,j=start;
      while(j<line.length-1 && length<160+60*(i%6)) {
        length+=Math.hypot(line[j][0]-line[j+1][0],line[j][1]-line[j+1][1]); j++;
      }
      const goal={x:line[j][0],z:line[j][1]};
      bus.emit('vehicle',{vehicle:models[i%models.length]});
      bus.emit('teleport',{x,z,yaw});
      modules.life.update(.05);
      let meters=0,seconds=0,off=false;
      const cars=ctx.life.snapshot().length;
      hit=null;
      drive.auto.start(goal);
      while(drive.auto.active && seconds<180) {
        const {x,z}=p;
        modules.drive.update(.05); modules.life.update(.05);
        seconds+=.05;
        meters+=Math.hypot(x-p.x,z-p.z);
        if(!drive.space.at(p.x,p.z)) off=true;
      }
      const gap=Math.hypot(p.x-goal.x,p.z-goal.z);
      const ok=!!cars && !off && !hit && gap<7 && !drive.auto.active && p.speed===0;
      rows.push({i,road:road.name,model:p.vehicle,meters,seconds,gap,off,cars,hit,message,ok});
      drive.auto.stop();
    }
    return rows;
  });
  const good=rows.filter(r=>r.ok);
  const sum=k=>good.reduce((s,r)=>s+r[k],0);
  console.log({llegadas:good.length,kmh:3.6*sum('meters')/sum('seconds'),minimo:Math.min(...rows.map(r=>r.cars)),fallos:rows.filter(r=>!r.ok)});
  assert.equal(rows.length,40);
  assert.ok(good.length>=38);
  assert.deepEqual(errors,[]);
} finally {await close();}
