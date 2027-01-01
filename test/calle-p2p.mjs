// Dos navegadores por caso, con señalización real. Solo se congela la simulación:
// el anfitrión sigue enviando su flota por WebRTC hasta que sale de la sala.
import assert from 'node:assert/strict';
import {open} from './browser.mjs';
import {dodge} from '../src/life/calle.js';

for(const bus of [false,true]) {
  const runs=[];
  try {
    let hash='',id;
    for(const name of ['Sol','Mar']) {
      const run=await open({query:'test&net=1&kwaliteit=laag&taal=es'+hash});
      runs.push(run);
      const {page}=run;
      const scene=await page.evaluate(({bus,shift})=>{
        const {ctx,modules}=quyca;
        ctx.renderer.setAnimationLoop(null);
        ctx.setLang('es');
        ctx.bus.emit('vehicle',{vehicle:'voet'});
        // Rectas del anillo y de North End. El segundo punto es el centro del daño.
        const p=bus?{x:797.94962,z:-3732.08543,dx:.295363,dz:-.955385}:
          ctx.life.damage({x:1256.126,z:-4230.747});
        const {x,z,dx,dz}=p;
        Object.assign(ctx.player,{x:x+dx*8-dz*(bus?2:5),z:z+dz*8+dx*(bus?2:5),
          y:ctx.world.height(x,z),speed:bus?2:0,yaw:Math.atan2(-dz,dx)});
        ctx.life.update(.05);
        const cars=[...ctx.dynamic.values()].filter(o=>o.edge);
        const c=cars.find(o=>o.kind===(bus?'bus':'motor'));
        if(!c) throw Error('No se generó el vehículo');
        for(const other of cars) if(other!==c) other.x+=1000;
        // El bus de la regresión no es uno de los que ceden al ver la acera.
        if(bus) {
          ctx.dynamic.delete('life:v'+c.id);
          c.id=1;
          ctx.dynamic.set('life:v1',c);
        }
        const speed=bus?8:5;
        Object.assign(c,{x:x+shift*dz,z:z-shift*dx,dx,dz,speed,vx:speed*dx,vz:speed*dz,pass:null,dwell:0,stop:null});
        setInterval(()=>modules.net.update(),50);
        modules.net.toggle();
        return {id:c.id,x:c.x,z:c.z};
      },{bus,shift:bus?0:dodge(0,.4,1.625)});
      id??=scene.id;
      await page.getByLabel('Nombre',{exact:true}).fill(name);
      await page.getByText('Conectar',{exact:true}).click();
      await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
      hash=new URL(page.url()).hash;
      await page.evaluate(()=>quyca.modules.net.toggle());
      if(name==='Mar') await page.waitForFunction(({id,x,z})=>{
        const {ctx}=quyca,c=ctx.dynamic.get('life:v'+id);
        return !ctx.net.host && ctx.peers.size===1 && !c?.edge && c?.target && Math.hypot(c.target.x-x,c.target.z-z)<.01;
      },{...scene,id},{timeout:90000});
    }
    const [a,b]=runs.map(r=>r.page);
    await a.evaluate(()=>quyca.modules.net.session.leave());
    await b.waitForFunction(()=>quyca.ctx.net.host && !quyca.ctx.peers.size);
    const state=await b.evaluate(id=>{
      const {ctx}=quyca;
      ctx.life.update(.05);
      const c=ctx.dynamic.get('life:v'+id),h=c.edge.damage;
      return {id:c.id,kind:c.kind,pass:!!c.pass,speed:c.speed,shift:h?Math.hypot(c.x-h.x,c.z-h.z):0};
    },id);
    console.log('Relevo WebRTC',state);
    assert.equal(state.kind,bus?'bus':'motor');
    assert.equal(state.pass,false);
    if(bus) assert.ok(state.id===1 && state.speed<8 && state.speed>7);
    else assert.ok(state.shift>.8 && state.shift<1.1);
    for(const run of runs) assert.deepEqual([...run.errors,...await run.page.evaluate(()=>quyca.errors)],[]);
  } finally {await Promise.all(runs.map(r=>r.close()))}
}
