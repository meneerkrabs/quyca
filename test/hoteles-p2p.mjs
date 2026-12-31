// Tres mundos completos, con señalización real y salida de dos participantes.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { hotels } from '../src/interiors/stay.js';

const runs = [];
try {
  let hash = '';
  for (const name of ['Sol','Mar','Luna']) {
    const run = await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page} = run;
    await page.evaluate(() => {
      const {ctx} = quyca;
      ctx.setLang('es');
      ctx.bus.on('net:msg',({from,type,data}) => {
        if (type==='interior' && data && ctx.peers.get(from)?.name==='Mar') window.poses++;
      });
      window.poses = 0;
    });
    await page.evaluate(([x,z,yaw]) => {
      const {ctx} = quyca;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
      ctx.interiors.enter();
    },hotels[0].puerta);
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(() => quyca.ctx.net.id !== 'ik');
    hash = new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a,b,c] = runs.map(r => r.page);
  const all = fn => Promise.all([a,b,c].map(fn));
  await all(page => page.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:90000}));
  assert.ok(await a.evaluate(()=>quyca.ctx.net.host));
  await a.evaluate(()=>{quyca.ctx.clock.hours=22;});
  await all(p => p.waitForFunction(()=>quyca.ctx.clock.hours>=22));
  const walk = async () => {
    await b.keyboard.down('w');
    await b.waitForFunction(()=>quyca.ctx.interiors.visit.z < -2.1);
    await b.keyboard.up('w');
  };
  await walk();
  await c.waitForFunction(()=>window.poses>0);
  await b.locator('.interiors-act').dblclick();
  await b.waitForFunction(()=>quyca.ctx.interiors.visit.privateRoom);
  await walk();
  await all(p=>p.waitForFunction(()=>quyca.ctx.peers.size===2));
  const poses = await c.evaluate(()=>window.poses);
  const agree = p => p.locator('.interiors-night button').first().click({timeout:8000});
  const sleep = p => p.evaluate(()=>quyca.ctx.interiors.sleep());
  await b.keyboard.press('f');
  await agree(a);
  await c.locator('.interiors-night button').last().click({timeout:8000});
  await all(p=>p.waitForFunction(()=>document.querySelector('.interiors-night').hidden));
  assert.ok(await a.evaluate(()=>quyca.ctx.clock.hours>=22));
  assert.ok(await b.evaluate(()=>quyca.modules.game.state.energy>99 && quyca.modules.game.state.returnTo));
  assert.equal(await c.evaluate(()=>window.poses),poses);
  await sleep(a);
  await agree(b);
  await c.waitForFunction(()=>!document.querySelector('.interiors-night').hidden);
  assert.ok(await a.evaluate(()=>quyca.ctx.clock.hours>=22));
  await c.evaluate(()=>quyca.modules.net.session.leave());
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>quyca.ctx.clock.day===2 && quyca.ctx.clock.hours<8)));
  // Perder solo la confirmación inmediata. El siguiente reloj debe llevar la decisión.
  await b.evaluate(()=>{
    const {bus}=quyca.ctx, emit=bus.emit;
    bus.emit=(type,data)=>{
      if (type==='net:msg' && data.type==='night' && data.data?.op==='commit') {
        window.perdida=data.data.id;
        bus.emit=emit;
        return;
      }
      emit(type,data);
    };
  });
  await sleep(b);
  await agree(a);
  await b.waitForFunction(()=>quyca.ctx.clock.day===3);
  await b.waitForFunction(()=>window.perdida && quyca.ctx.net.morning?.id===window.perdida);
  assert.deepEqual(await b.evaluate(()=>quyca.ctx.net.morning),await a.evaluate(()=>quyca.ctx.net.morning));
  await a.evaluate(()=>quyca.modules.net.session.leave());
  await b.waitForFunction(()=>quyca.ctx.net.host && !quyca.ctx.peers.size);
  assert.equal(await b.evaluate(()=>quyca.ctx.clock.day),3);
  for (const {page,errors} of runs) {
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
  }
  console.log('Sin poses privadas; rechazo, salida, unanimidad y relevo confirmados');
} finally { await Promise.all(runs.map(r=>r.close())); }
