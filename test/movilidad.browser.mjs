import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

const folder = 'dist/schermen/movilidad';
await mkdir(folder, {recursive:true});
for (const mobile of [false,true]) {
  const {page, close, errors} = await open({mobile,query:'test&kwaliteit=laag'});
  try {
    const shot = async name => {
      await page.evaluate(() => { const {ctx}=quyca; ctx.renderer.render(ctx.scene,ctx.camera); });
      await page.screenshot({path:`${folder}/${name}-${mobile?'movil':'pc'}.png`});
    };
    const initial = await page.evaluate(() => {
      const {ctx}=quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.bus.emit('vehicle',{vehicle:'golfkar-lang'});
      return {...ctx.player};
    });
    if (!mobile) {
      await page.mouse.move(660,440);
      await page.mouse.down({button:'right'});
      await page.mouse.move(705,340);
      const speed = await page.evaluate(()=>{
        for(let i=0;i<30;i++) quyca.modules.drive.update(1/60);
        return quyca.ctx.player.speed;
      });
      await page.mouse.up({button:'right'});
      assert.ok(speed>1,String(speed));
    }
    await page.evaluate(initial=>{
      const {ctx,step}=quyca;
      ctx.bus.emit('teleport',initial);
      for (let i=0;i<15;i++) step(1/60);
    },initial);
    await shot('carrito');
    if (mobile) {
      const box = await page.locator('.drive-gas').boundingBox();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+10,y:box.y+10}]});
      await page.evaluate(()=>{ for (let i=0;i<40;i++) quyca.modules.drive.update(1/60); });
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      assert.ok(await page.evaluate(()=>quyca.ctx.player.speed>1));
    }
    const speeds = await page.evaluate(initial=>{
      const {ctx,modules}=quyca;
      const buttons = Array.from({length:17},(_,i)=>({value:+(i===7),pressed:i===7}));
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{axes:[.2,0,0,0],buttons}]});
      const result = ['suv','pickup','golfkar-lang'].map(vehicle=>{
        ctx.bus.emit('vehicle',{vehicle});
        ctx.bus.emit('teleport',initial);
        for (let i=0;i<40;i++) modules.drive.update(1/60);
        return ctx.player.speed;
      });
      delete navigator.getGamepads;
      return result;
    },initial);
    assert.ok(speeds.every(s=>s>1));
    assert.equal(new Set(speeds).size,3);
    const result = await page.evaluate(() => {
      const {ctx,step,modules} = quyca, {player:p,drive,dynamic} = ctx;
      ctx.renderer.setAnimationLoop(null);
      drive.toggle();
      const own = drive.parked;
      const car = [...dynamic.values()].find(c => c.kind === 'auto');
      Object.assign(car,{speed:0,vx:0,vz:0});
      Object.assign(p,{x:car.x+car.dz*2,z:car.z-car.dx*2});
      dynamic.set('testigo',{kind:'mens',x:car.x,z:car.z});
      modules.game.action();
      [...document.querySelectorAll('button')].find(b=>/Stelen|Robar/.test(b.textContent))?.click();
      dynamic.delete('testigo');
      for (let i=0;i<160;i++) step(1/60);
      return [drive.source, drive.parked === own, dynamic.has('life:v'+car.id), !!ctx.report];
    });
    assert.deepEqual(result,['theft',true,false,true]);
    await shot('reporte');
    assert.ok(await page.evaluate(()=>{
      const rect = document.querySelector('.police-panel').getBoundingClientRect();
      return rect.bottom < innerHeight*.51 || rect.left > innerWidth*.58;
    }), 'El panel no debe cubrir el vehículo');
    await page.locator('.police-panel button:visible').first().click();
    assert.equal(await page.evaluate(()=>quyca.ctx.player.mode),'voet');
    assert.ok(await page.evaluate(()=>{
      const {ctx,step}=quyca;
      ctx.bus.emit('police:theft');
      for(let i=0;i<140;i++) step(1/60);
      const panel=document.querySelector('.police-panel');
      const click=re=>[...panel.querySelectorAll('button')].find(b=>re.test(b.textContent))?.click();
      click(/Teruggeven|Devolver/);
      const refused=ctx.report && panel.innerText.includes('Ya no tiene el vehículo');
      click(/Bezwaar|Reclamar/);
      return refused && !ctx.report;
    }), 'No se puede devolver un vehículo abandonado');
    const trip = await page.evaluate(() => {
      const {ctx,modules}=quyca, {drive,player:p}=ctx;
      const origin = drive.parked;
      Object.assign(p,{x:origin.x,z:origin.z});
      const before = modules.game.balance;
      modules.game.menu();
      const click = re => [...document.querySelectorAll('button')].find(b=>re.test(b.textContent))?.click();
      click(/Taxi ·/);
      const fare = document.querySelector('.game-fare');
      if (!fare) return document.body.innerText.slice(-500);
      const amount = +fare.dataset.cost;
      fare.click(); fare.click();
      const start = drive.source;
      let steps = 0;
      while (drive.source && steps++ < 30000) modules.drive.update(.1);
      return [start,amount,before-modules.game.balance,p.mode,drive.parked===origin];
    });
    assert.equal(trip[0],'taxi',JSON.stringify(trip));
    assert.ok(trip[1] > 0);
    assert.deepEqual(trip.slice(2),[trip[1],'voet',true]);
    const early = await page.evaluate(() => {
      const {ctx,modules}=quyca;
      modules.game.menu();
      [...document.querySelectorAll('button')].find(b=>/Taxi ·/.test(b.textContent)).click();
      document.querySelector('.game-fare').click();
      for (let i=0;i<20;i++) quyca.step(.05);
      const riding = ctx.player.passenger;
      return [riding, document.querySelector('.game-task').textContent];
    });
    assert.equal(early[0],true);
    assert.match(early[1],/^Taxi/);
    if (mobile) assert.equal(await page.locator('.drive-gas:visible,.drive-steer:visible').count(),0);
    await shot('taxi');
    await page.locator('.game-context').click({timeout:2500});
    assert.equal(await page.evaluate(()=>quyca.ctx.player.mode),'voet');
    const station = async () => page.evaluate(() => {
      const {ctx,modules}=quyca;
      ctx.renderer.setAnimationLoop(null);
      if (ctx.player.mode !== 'voet') ctx.drive.toggle();
      ctx.bus.emit('teleport',{x:1792,z:-4550});
      modules.game.menu();
      [...document.querySelectorAll('button')].find(b=>/Verhuur|Alquiler/.test(b.textContent))?.click();
      return modules.game.balance;
    });
    const balance = await station();
    await shot('alquiler');
    await page.locator('.game-rent').first().click({timeout:3000});
    assert.equal(await page.evaluate(()=>quyca.ctx.player.vehicle),'suv');
    await page.evaluate(()=>{
      const {ctx,step}=quyca;
      for (let i=0;i<50;i++) step(1/60);
    });
    await shot('suv');
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>2);
    assert.equal(await station(),balance-18000);
    await page.locator('.game-return').click({timeout:3000});
    assert.deepEqual(await page.evaluate(()=>[JSON.parse(localStorage.getItem('quyca.test.game')).rental,quyca.ctx.drive.parked.vehicle]),['','golfkar']);
    const shared = await page.evaluate(() => {
      const {ctx,modules}=quyca, {net,drive,bus,peers,player:p}=ctx;
      net.id='Ana';
      let request;
      net.send=(type,data)=>{ if (type==='ride:request') request=data; return true; };
      const other = {...p,vehicle:'suv',mode:'voertuig',name:'Luis',speed:0};
      peers.set('Luis',other);
      const own=drive.parked, states=[];
      for (const kind of ['guest','loan']) {
        modules.game.menu();
        document.querySelector('.game-'+kind)?.click();
        const accept=from=>bus.emit('net:msg',{from,type:'ride:accept',data:{...request,to:'Ana'}});
        accept('Otro'); states.push(drive.source);
        accept('Luis'); states.push(drive.source);
        if (kind==='guest') { other.x+=2; modules.drive.update(.1); states.push(p.x===other.x); }
        drive.toggle(); states.push(p.mode,drive.parked===own);
      }
      return states;
    });
    assert.deepEqual(shared,[null,'guest',true,'voet',true,null,'loan','voet',true]);
    const owner = await page.evaluate(() => {
      const {ctx}=quyca, {drive,bus,peers,player:p}=ctx;
      bus.emit('vehicle',{vehicle:'suv'});
      peers.set('Luis',{...p,name:'Luis',mode:'voet',vehicle:'voet'});
      const request = {from:'Luis',type:'ride:request',data:{to:'Ana',kind:'loan',token:42,vehicle:'suv'}};
      bus.emit('net:msg',request);
      const choose = re=>[...document.querySelectorAll('button')].find(b=>re.test(b.textContent))?.click();
      choose(/Weigeren|Rechazar/);
      const refused = p.mode;
      bus.emit('net:msg',request);
      choose(/Toestaan|Aceptar/);
      drive.toggle();
      const lent = [p.mode,!!drive.parked];
      bus.emit('net:msg',{...request,type:'ride:end'});
      return [refused,...lent,drive.parked?.vehicle];
    });
    assert.deepEqual(owner,['voertuig','voet',false,'suv']);
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}