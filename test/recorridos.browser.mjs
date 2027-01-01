import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const {page,close,errors}=await open({query:'test&kwaliteit=laag&manual'});
try {
  const rows=await page.evaluate(()=>{
    const {ctx,step}=quyca,{drive,player:p,world,bus}=ctx;
    ctx.renderer.setAnimationLoop(null);
    if(ctx.life.snapshot().length) throw Error('La simulación avanzó antes del primer paso');
    const models=['auto','motor','golfkar','pickup','scooter','suv','golfkar-lang'];
    const roads=world.roads.filter(r=>['trunk','tertiary','residential','unclassified'].includes(r.kind) && r.name)
      .sort((a,b)=>b.line.length-a.line.length);
    // Dos vías distintas que comparten un cruce, al menos 60 m por cada ramal.
    const joins=new Map(), turns=[];
    for(const road of roads) for(const [i,a] of road.line.entries()) {
      const key=a.join(',');
      if(!joins.has(key)) joins.set(key,[]);
      for(const sign of [-1,1]) {
        const line=[a];
        for(let j=i+sign;road.line[j] && Math.hypot(line.at(-1)[0]-a[0],line.at(-1)[1]-a[1])<110;j+=sign) line.push(road.line[j]);
        const b=line.at(-1), d=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(d>=60) joins.get(key).push({line,road,sign,angle:Math.atan2(b[1]-a[1],b[0]-a[0])});
      }
    }
    for(const arms of joins.values()) {
      const pair=arms.flatMap(a=>arms.map(b=>[a,b])).find(([a,b])=>a.road.name!==b.road.name &&
        (!a.road.oneway || a.road.oneway===-a.sign) && (!b.road.oneway || b.road.oneway===b.sign) &&
        Math.abs(Math.cos(a.angle-b.angle))<.65);
      if(pair) turns.push(pair);
    }
    if(turns.length<24) throw Error('Cruces: '+turns.length);
    const rows=[];
    let message,hit;
    bus.on('notify',e=>message=e.text);
    bus.on('hit',e=>hit=e.kind);
    for(let i=0;i<40;i++) {
      const pair=i<16?null:turns[Math.floor((i-16)*turns.length/24)];
      const road=pair?pair[0].road:roads[0];
      const line=pair?pair[0].line.slice().reverse().concat(pair[1].line.slice(1)):road.line.slice();
      if(!pair && (road.oneway===-1 || (!road.oneway && i%2))) line.reverse();
      const start=i<16?Math.floor((line.length-28)*((i*7)%16)/16):0;
      const [a,b]=line.slice(start),yaw=Math.atan2(a[0]-b[0],a[1]-b[1]);
      const offset=road.oneway?0:road.width/4;
      const x=a[0]+offset*Math.cos(yaw),z=a[1]-offset*Math.sin(yaw);
      let length=0,j=start;
      while(j<line.length-1 && (pair || length<160+60*(i%6))) {
        length+=Math.hypot(line[j][0]-line[j+1][0],line[j][1]-line[j+1][1]); j++;
      }
      const goal={x:line[j][0],z:line[j][1]};
      bus.emit('vehicle',{vehicle:models[i%models.length]});
      bus.emit('teleport',{x,z,yaw});
      step(.05);
      let meters=0,seconds=0,off=false;
      const cars=ctx.life.snapshot().length;
      hit=message=null;
      drive.auto.start(goal);
      while(drive.auto.active && seconds<180) {
        const {x,z}=p;
        step(.05);
        seconds+=.05;
        meters+=Math.hypot(x-p.x,z-p.z);
        if(!drive.space.at(p.x,p.z)) off=true;
      }
      const gap=Math.hypot(p.x-goal.x,p.z-goal.z);
      const ok=!!cars && message===ctx.t('Aangekomen','Llegaste') && !off && !hit && gap<7 && !drive.auto.active && p.speed===0;
      rows.push({i,giro:pair?.[1].road.name,road:road.name,model:p.vehicle,meters,seconds,gap,off,cars,hit,message,ok});
      drive.auto.stop();
    }
    if(quyca.errors.length) throw Error(quyca.errors.join(';'));
    return rows;
  });
  const good=rows.filter(r=>r.ok);
  const sum=k=>good.reduce((s,r)=>s+r[k],0);
  console.log({porcentaje:100*good.length/rows.length,llegadas:good.length,kmh:3.6*sum('meters')/sum('seconds'),minimo:Math.min(...rows.map(r=>r.cars)),fallos:rows.filter(r=>!r.ok)});
  assert.equal(rows.length,40);
  assert.equal(rows.filter(r=>r.giro && r.giro!==r.road).length,24);
  assert.ok(good.length>=38);
  assert.deepEqual(errors,[]);
} finally {await close();}
