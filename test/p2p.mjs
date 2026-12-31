import assert from 'node:assert/strict';
import { setup, mesh, bytes } from './net.browser.mjs';

const count = Number(process.argv[2] || 4);
const run = await setup();
try {
  const first = await run.player('Ana');
  const hash = new URL(first.url()).hash, t = Date.now();
  const pages = [first];
  // Spreid de aanmeldingen om de openbare relays niet tegelijk te belasten.
  for (let i=1;i<count;i++) pages.push(await run.player(`Luz${i}`,hash));
  await mesh(pages);
  console.log(`${count} spelers verbonden in ${Date.now()-t} ms`);
  const id = await first.evaluate(() => lab.ctx.net.id);
  await first.evaluate(() => { lab.ctx.clock.hours = 16; lab.ctx.weather.rain = .6; lab.move(202,152); });
  await Promise.all(pages.slice(1).map(p => p.waitForFunction(id => lab.ctx.net.hostId === id &&
    lab.ctx.peers.get(id)?.x === 202 && lab.ctx.clock.hours === 16 && lab.ctx.weather.rain === .6 && lab.traffic === 20200,id)));
  const before = await Promise.all(pages.map(bytes));
  await Promise.all(pages.map(p => p.evaluate(() => { lab.timer = setInterval(() => lab.ctx.player.x += .2,50); })));
  await first.waitForTimeout(4000);
  const after = await Promise.all(pages.map(bytes));
  await Promise.all(pages.map(p => p.evaluate(() => clearInterval(lab.timer))));
  for (const k of ['sent','received']) {
    const rates = after.map((a,i) => Math.round(1000*(a[k]-before[i][k])/(a.t-before[i].t)));
    console.log(k,'B/s per speler',rates, 'gemiddeld',Math.round(rates.reduce((a,b)=>a+b)/count));
    assert.ok(rates.every(n => n>0));
  }
  const b = pages[1];
  await first.evaluate(async () => {
    for (const a of [['p',[9999,1,2,0],1,'auto','voertuig','Ana',Date.now()], ['m','race','<b>'], ['m','race','x'.repeat(4096)]])
      await lab.net.session.channel.send(JSON.stringify(a));
    lab.ctx.net.send('race',{ok:true});
  });
  await b.waitForFunction(() => lab.messages.some(m => m.data.ok));
  assert.equal(await b.evaluate(() => lab.messages.length),1);
  assert.ok(await b.evaluate(id => lab.ctx.peers.get(id).x < 300,id));
  await b.evaluate(async () => {
    await lab.net.session.channel.send(JSON.stringify(['w',[2,1,0],[0,0,0,0,0,false,0,false],null]));
    for (let i=0;i<120;i++) lab.ctx.net.send('burst',i);
  });
  await first.waitForFunction(() => lab.messages.length > 0);
  await first.waitForTimeout(400);
  assert.equal(await first.evaluate(() => lab.ctx.clock.hours),16);
  assert.ok(await first.evaluate(() => lab.messages.length <= 80)); // hooguit twee vensters
  await first.evaluate(() => { lab.paused = true; });
  await Promise.all(pages.slice(1).map(p => p.waitForFunction(id => lab.ctx.net.hostId !== id && !lab.ctx.peers.has(id),id)));
  await first.evaluate(() => { lab.paused = false; });
  await mesh(pages);
  const host = await b.evaluate(() => lab.ctx.net.hostId);
  assert.notEqual(host,id);
  await Promise.all(pages.map(p => p.waitForFunction(h => lab.ctx.net.hostId === h,host)));
  const ids = await Promise.all(pages.map(p => p.evaluate(() => lab.ctx.net.id)));
  const [leaving] = pages.splice(ids.indexOf(host),1);
  await leaving.getByText('Verlaten').click();
  await mesh(pages);
  const next = await first.evaluate(() => lab.ctx.net.hostId);
  assert.notEqual(next,host);
  await Promise.all(pages.map(p => p.waitForFunction(h => lab.ctx.net.hostId === h,next)));
  await leaving.getByText('Verbinden',{exact:true}).click();
  pages.push(leaving); await mesh(pages);
  await first.getByText('Blokkeren').first().click();
  await first.waitForFunction(n => lab.ctx.peers.size === n-2,count);
  assert.deepEqual(run.errors,[]);
  console.log('beweging, tijd, weer, verkeer, invoercontrole, slaap, vertrek, overname, herverbinden en blokkeren OK');
} finally { await run.close(); }
