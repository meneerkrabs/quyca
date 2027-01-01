// Tres mundos con transporte controlado para cortar un solo enlace o perder un acuse.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { valid } from '../src/net/protocol.js';

const tabs = [], pages = {}, poses = {};
const ids = ['a','b','c'];
const send = async (id,targets) => {
  const messages = await pages[id].evaluate(() => queue.splice(0));
  for (const m of messages) assert.ok(valid(['m',m.type,m.data]));
  for (const target of targets) await pages[target].evaluate(ms => {
    for (const m of ms) quyca.ctx.bus.emit('net:msg',m);
  },messages);
};
const step = (id,n=6) => pages[id].evaluate(n => { f.step(.05,n); return f.state(); },n);
const restart = id => pages[id].evaluate(() => document.querySelectorAll('.futbol-panel button')[1].click());
const exchange = async () => {
  for (let i=0;i<5;i++) {
    await step('c'); await send('c','b');
    await step('b'); await send('b','c');
  }
};
try {
  for (const id of ids) {
    const tab = await open({query:'test&net=1&manual',mobile:true});
    tabs.push(tab);
    pages[id] = tab.page;
    await tab.page.evaluate(id => {
      const {ctx,modules} = quyca;
      ctx.renderer.setAnimationLoop(null);
      window.f = modules.futbol;
      const s = f.spot;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:s.x+s.vx*12,z:s.z+s.vz*12,yaw:0});
      ctx.net.id = id;
      window.queue = [];
      ctx.net.send = (type,data) => { queue.push({type,data,from:id}); return true; };
    },id);
  }
  async function prepare(idsOnPitch) {
    for (const id of ids) poses[id] = await pages[id].evaluate(() => {
      const {ctx} = quyca;
      ctx.peers.clear(); f.stop(); queue.length = 0;
      if (!f.start()) throw Error('No se pudo entrar');
      const {x,z} = f.spot;
      return {x,z,y:0,yaw:0,mode:'futbol',vehicle:'voet',speed:0,name:ctx.net.id};
    });
    for (const id of ids) await pages[id].evaluate(poses => {
      const {ctx} = quyca;
      for (const [key,pose] of Object.entries(poses)) if (key !== ctx.net.id) ctx.peers.set(key,pose);
    },poses);
    await pages.a.evaluate(team => {
      f.match.setHumans(team); f.match.score[0]=2; f.place({ball:[0,0]}); f.step(.01);
    },idsOnPitch);
    await send('a','bc'); await send('b','a'); await send('c','a'); await send('a','bc');
  }
  for (const first of ['b','c','retirada']) {
    await prepare(['a','b']);
    assert.ok((await step('c',1)).waiting);
    await send('c','a'); await send('a','bc');
    assert.ok((await step('c',1)).waiting, 'sin testigo no hay puesto');
    await send('b','a'); await send('a','c');
    assert.equal((await step('c',1)).me.slot,2);
    if (first === 'retirada') {
      // C recibió el puesto, pero A pierde el enlace antes de recibir su acuse.
      await pages.c.evaluate(() => { queue.length = 0; });
      await pages.a.evaluate(() => { quyca.ctx.peers.delete('c'); f.step(.05,4); });
      const withdrawn = await pages.a.evaluate(() => queue.at(-1).data);
      assert.equal(withdrawn.offer,null);
      assert.deepEqual(withdrawn.ids.filter(Boolean),['a','b']);
      await send('a','b');
    } else {
      await send('c','a'); await send('a',first);
    }
    for (const id of ['b','c']) await pages[id].evaluate(() => { quyca.ctx.peers.clear(); f.step(.05,8); });
    assert.ok((await step('c')).suspended);
    if (first === 'retirada') assert.ok((await step('b')).leader, 'relevo directo antes de reconectar');
    for (const id of ['b','c']) await pages[id].evaluate(poses => {
      const {ctx} = quyca, other = ctx.net.id === 'b' ? 'c' : 'b';
      ctx.peers.set(other,poses[other]);
    },poses);
    await exchange();
    if (first !== 'b') {
      assert.ok((await step('b')).suspended && (await step('c')).suspended);
      await restart('c'); await exchange();
      assert.ok((await step('b')).suspended && (await step('c')).suspended, 'no reiniciar unilateralmente');
      await restart('b'); await exchange();
    }
    const b = await step('b',1), c = await step('c',1);
    assert.ok(b.leader && !c.leader && !b.suspended && !c.suspended);
    assert.deepEqual(b.humans,['b','c']); assert.deepEqual(c.humans,b.humans);
    assert.deepEqual(b.score,first === 'b' ? [2,0] : [0,0]);
    assert.deepEqual(b.score,c.score);
    console.log('Admisión parcial',first,b.score,b.me.slot,c.me.slot);
  }
  for (const goal of [true,false]) for (const split of [true,false]) {
    await prepare(ids);
    await pages.a.evaluate(goal => { f.place({ball:goal ? [10.5,0] : [1,7]}); f.step(.01); },goal);
    await send('a',split ? 'bc' : 'c');
    for (const id of ['b','c']) {
      const before = await pages[id].evaluate(split => {
        const {peers} = quyca.ctx;
        peers.delete('a'); if (split) peers.clear();
        return f.match.pack();
      },split);
      const s = await step(id,90);
      assert.ok(s.suspended && !s.leader && s.playing);
      assert.deepEqual(await pages[id].evaluate(() => f.match.pack()),before);
      assert.ok(await pages[id].evaluate(() => f.panelOpen && !f.kick(1)));
      assert.equal(s.phase, !split && id==='b' ? 'play' : goal ? 'goal' : 'out');
    }
    for (const id of ['b','c']) await pages[id].evaluate(poses => {
      const {ctx} = quyca, other = ctx.net.id === 'b' ? 'c' : 'b';
      ctx.peers.set(other,poses[other]);
    },poses);
    await exchange();
    if (!split) {
      await restart('b'); await exchange();
      assert.ok((await step('b')).suspended && (await step('c')).suspended);
      await restart('c'); await exchange();
    }
    const b = await step('b',1); await send('b','c'); const c = await step('c',1);
    assert.ok(b.leader && !c.leader && !b.suspended && !c.suspended);
    assert.deepEqual(b.score,split ? [goal ? 3 : 2,0] : [0,0]);
    assert.deepEqual(c.score,b.score); assert.deepEqual(c.humans,['b','c']);
    console.log({goal,split,score:b.score,phase:b.phase});
  }
  for (const {page} of tabs) assert.deepEqual(await page.evaluate(() => quyca.errors),[]);
} finally { for (const tab of tabs) await tab.close(); }
