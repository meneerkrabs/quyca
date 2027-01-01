import {open} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&manual&taal=es'});
  try {
    for(const shop of [false,true]) {
      const tag=`calle-${mobile?'movil':'pc'}-${shop?'tienda':'via'}`;
      const stats=await page.evaluate(shop=>{
        const {ctx,step,errors}=quyca,{camera,world,renderer,player}=ctx;
        renderer.setAnimationLoop(null);
        ctx.bus.emit('vehicle',{vehicle:'voet'});
        const [x,z,dx,dz]=shop?[2025.3,-4576.14,.819,.574]:[2059.1,-4583.75,.516,.857];
        Object.assign(ctx.clock,{hours:7.5,day:2,rate:0});
        Object.assign(player,{x:x+dx*7,z:z+dz*7,y:world.height(x,z)});
        for(let i=0;i<10;i++) step(.04);
        const y=world.height(x,z);
        camera.position.set(x+dx*5.9,y+2.35,z+dz*5.9);
        camera.lookAt(x,y+(shop?1:.35),z);
        renderer.render(ctx.scene,camera);
        const center=new ctx.THREE.Vector3(x,y+.4,z).project(camera);
        const life=ctx.life;
        const evidence=shop?life.street.update(.01,[],[]).length:life.damage({x,z})?.estimated;
        return {...quyca.info,center,errors,quality:ctx.quality,evidence,mode:player.mode};
      },shop);
      const cdp=await page.context().newCDPSession(page);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap=await cdp.send('Runtime.getHeapUsage');
      await cdp.detach();
      stats.bytes=heap.usedSize+heap.backingStorageSize;
      console.log(tag,stats);
      assert.deepEqual(stats.errors,[]);
      assert.equal(stats.mode,'voet');
      assert.equal(stats.evidence,shop?2:true);
      assert.ok(Math.abs(stats.center.x)<.45 && Math.abs(stats.center.y)<.45);
      if(mobile) assert.ok(stats.quality==='laag'&&stats.calls<=120&&stats.triangles<=600000&&stats.bytes<=250e6);
      await page.screenshot({path:`dist/schermen/${tag}.png`});
    }
    const result=await page.evaluate(()=>{
      const {ctx}=quyca,{life,player,clock,weather}=ctx;
      const {sites,homes}=life.district;
      const h=sites.find(o=>o.type===0 && o.pile);
      Object.assign(player,{x:h.x,z:h.z});
      const truck={kind:'auto',id:7,x:h.pile.x,z:h.pile.z,vx:3,vz:0,dx:1,dz:0};
      for(let i=0;i<30;i++) {
        truck.vx+=.1;
        life.street.update(.05,[truck],[]);
      }
      const count=life.street.clouds.count;
      life.street.update(2,[],[]);
      const wet=[];weather.wet=0;
      for(weather.rain of [0,1]) life.street.draw(new ctx.THREE.Object3D(),()=>{},color=>wet.push(color));
      const zone={x:h.x,z:h.z,r:4};
      (ctx.reserved??=[]).push(zone);
      const excluded=!life.damage(h);ctx.reserved.pop();
      clock.day=6; clock.hours=20;
      const overlap=homes.some(a=>{player.x=a.x;player.z=a.z;return life.sources().length===2});
      Object.assign(player,{x:0,z:0});
      return {excluded,count,clear:life.street.clouds.count===0,clean:h.collected===2,
        wet:wet.includes(0x599bb8)&&wet.includes(0x211c22),overlap,away:life.sources().length===0};
    });
    console.log(result);
    assert.ok(result.count>0 && result.count<=(mobile?6:14));
    assert.ok(Object.values(result).every(Boolean));
    const ride=await page.evaluate(()=>{
      const {ctx,modules}=quyca,{life,player}=ctx;
      const h=life.district.sites.find(o=>o.type===0);
      let n=0;
      ctx.bus.on('street:bump',()=>n++);
      Object.assign(player,{vehicle:'motor',mode:'voertuig',x:h.x,z:h.z,yaw:Math.atan2(-h.dx,-h.dz),speed:9});
      modules.drive.update(.04);
      return {n,speed:player.speed,lift:player.y-ctx.drive.space.ground(player.x,player.z)};
    });
    assert.ok(ride.n===1 && ride.speed<8 && ride.lift>.17,JSON.stringify(ride));
    await page.evaluate(()=>{quyca.ctx.setLang('es');quyca.modules.game.menu()});
    await page.getByText('Ajustes',{exact:true}).click();
    for(const n of [50,0,100]) await page.getByText(`Música de las casas: ${n} %`,{exact:true}).click();
    assert.equal(await page.evaluate(()=>quyca.ctx.houseVolume),.5);
    assert.deepEqual(errors,[]);
  } finally {await close()}
}

// Fuera de ?test: comprobar el gesto y el grafo real de Web Audio, no solo el modelo.
const {page,errors,close}=await open({query:'taal=es'});
try {
  await page.evaluate(()=>{
    const {ctx}=quyca;
    ctx.renderer.setAnimationLoop(null);
    const create=AudioContext.prototype.createStereoPanner;
    window.channels=[];
    AudioContext.prototype.createStereoPanner=function(){
      const channel=create.call(this),connect=channel.connect.bind(channel);
      channel.connect=node=>{channels.push(node.gain);return connect(node)};
      return channel;
    };
  });
  await page.mouse.click(560,350);
  const sound=await page.evaluate(()=>{
    const {ctx,modules}=quyca;
    Object.assign(ctx.clock,{hours:20,day:6});
    let active=false;
    for(const r of ctx.world.roads) {
      for(const [x,z] of r.line) {
        if(z> -4150 || z< -5000) continue;
        Object.assign(ctx.player,{x,z});
        if(ctx.life.sources().length===2) {active=true;break;}
      }
      if(active) break;
    }
    modules.drive.update(0);
    ctx.bus.emit('street:bump',.12);
    return {active,n:channels.length,errors:quyca.errors};
  });
  assert.deepEqual(sound,{active:true,n:2,errors:[]});
  const audible=()=>page.waitForFunction(()=>channels.every(g=>g.value>0));
  const silent=()=>page.waitForFunction(()=>channels.every(g=>g.value===0));
  await audible();
  await page.evaluate(()=>{
    const {ctx,modules}=quyca;
    (ctx.reserved??=[]).push({x:ctx.player.x,z:ctx.player.z,r:1});
    modules.drive.update(0);
  });
  await silent();
  await page.evaluate(()=>{quyca.ctx.reserved.pop();quyca.modules.drive.update(0)});
  await audible();
  await page.evaluate(()=>quyca.ctx.setLang('es'));
  await page.locator('.game-menu').click();
  await page.getByText('Ajustes',{exact:true}).click();
  await page.getByText('Música de las casas: 50 %',{exact:true}).click();
  await silent();
  console.log('Ganancias al silenciar',await page.evaluate(()=>channels.map(g=>g.value)));
  assert.deepEqual(errors,[]);
} finally {await close()}
