// Twee parallelle runners, ieder met een eigen rol en dezelfde eenmalige NET_CODE.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { setup } from './net.browser.mjs';

const role = process.argv[2], code = process.env.NET_CODE || process.argv[3];
assert.ok(['a','b'].includes(role) && code?.length >= 16, 'node test/net-duo.mjs a|b <gedeelde willekeurige code van minstens 16 tekens>');
const token = key => createHash('sha256').update(`${key}:${code}`).digest('hex').slice(0,36);
const run = await setup();
try {
  const page = await run.player(role,`#wereld=${token('world')}&sleutel=${token('key')}`);
  const other = role === 'a' ? 'b' : 'a';
  // Laat bij een mislukte proef zien of vinden of verbinden het probleem is.
  const state = () => page.evaluate(() => ({
    status: document.querySelector('[role=status]')?.textContent,
    relays: lab.net.relays?.(), rtc: window.rtc?.map(c => ({ ice: c.iceConnectionState, con: c.connectionState, kinds: c.kinds, remote: [...(c.remoteDescription?.sdp ?? '').matchAll(/typ (\w+)/g)].map(m => m[1]) })).filter(c => c.remote.length),
  }));
  const timer = setInterval(async () => { try { console.log(JSON.stringify(await state())); } catch {} }, 20000);
  await page.waitForFunction(name => [...lab.ctx.peers.values()].some(p => p.name === name),other,{timeout:150000});
  await page.evaluate(role => {
    lab.move(role === 'a' ? 201 : 199,150);
    setInterval(() => lab.ctx.net.send('duo',{role,seen:lab.messages.some(m => m.type === 'duo')}),300);
  },role);
  await page.waitForFunction(name => [...lab.ctx.peers.values()].some(p => p.name === name && p.x === (name === 'a' ? 201 : 199)) &&
    lab.messages.some(m => m.type === 'duo' && m.data.role === name && m.data.seen),other,{timeout:30000});
  await page.waitForTimeout(1800);
  assert.deepEqual(run.errors,[]);
  console.log(`${role}: positie en ontvangstbevestiging van ${other}`);
  clearInterval(timer);
} finally { await run.close(); }
