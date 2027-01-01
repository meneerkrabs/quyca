import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
const runs = [];
try {
  let hash = '';
  for (const name of ['Sol','Mar']) {
    const run = await open({mobile:!!hash,query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page} = run;
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(() => quyca.ctx.net.id !== 'ik');
    hash = new URL(page.url()).hash;
  }
  const [a,b] = runs.map(r=>r.page);
  const mesh = () => Promise.all([a,b].map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===1,null,{timeout:100000})));
  const state = (p,re) => p.locator('.net-tunal').getByText(re).waitFor({timeout:15000});
  const click = (p,name) => p.locator('.net-panel').getByRole('button',{name}).click({timeout:15000});
  await mesh();
  const skew = ms => b.evaluate(ms => {
    window.realNow ??= Date.now;
    Date.now = () => realNow()+ms;
  },ms);
  await skew(3000);
  for (const p of [a,b]) await p.locator('.net-tunal summary').click();
  const focused = p => p.evaluate(()=>document.activeElement === document.querySelector('.net-tunal summary'));
  await a.evaluate(()=>quyca.ctx.bus.on('net:msg',({type,data})=>{
    if (type.startsWith('tunal:offer:')) window.previous = [type,data];
  }));
  await click(b,/Enviar muestra/);
  await state(b,/pendiente de aceptación/);
  await state(a,/Elegir emisor/);
  await state(a,/SIMULACIÓN/);
  await state(a,/Elegir emisor 1 · [2-9] s/);
  await click(a,/Elegir emisor/);
  await state(b,/Muestra aceptada/);
  assert.ok(await focused(a));
  for (const [i,p] of [a,b].entries()) {
    await state(p,/PRUEBA/);
    const text = await p.locator('.net-tunal').innerText();
    assert.ok(Number(text.match(/Antigüedad: (\d+)/)?.[1]) >= 2);
    await p.screenshot({path:`dist/schermen/tunal-red-${i}.png`});
  }
  const replay = async delay => b.evaluate(([delay,[type,data]])=>{
    const {net} = quyca.ctx;
    const source = delay ? data[5]-delay : realNow()-50;
    if (!net.direct(net.hostId,type,data.with(5,source))) throw Error('No se pudo reenviar la prueba');
  },[delay,await a.evaluate(()=>previous)]);
  await replay(91000);
  await click(b,/Enviar muestra/);
  await state(a,/Elegir emisor 2/);
  await a.locator('.net-tunal button:visible').focus();
  await click(b,/^Salir$/);
  await state(a,/SIMULACIÓN/);
  assert.ok(await focused(a));
  assert.equal(await a.locator('.net-tunal button:visible').count(),0);
  await b.locator('.net-tunal summary').click();
  await skew(0);
  await click(b,/^Conectar$/);
  await mesh();
  await skew(-3000);
  await b.locator('.net-tunal summary').click();
  await state(b,/El anfitrión elige/);
  await replay(0);
  await click(b,/Enviar muestra/);
  await click(a,/Elegir emisor 3/);
  await state(b,/Muestra aceptada/);
  await skew(0);
  await click(a,/^Salir$/);
  await b.waitForFunction(()=>quyca.ctx.net.host && !quyca.ctx.peers.size);
  await state(b,/SIMULACIÓN/);
  await click(a,/^Conectar$/);
  await mesh();
  await click(a,/Enviar muestra/);
  await click(b,/Elegir emisor/);
  await state(a,/Muestra aceptada/);
  await click(a,/Enviar muestra/);
  await state(b,/Elegir emisor/);
  await b.locator('.net-tunal button:visible').focus();
  await a.evaluate(()=>{
    for (const {connection} of Object.values(quyca.modules.net.session.room.getPeers())) connection.close();
  });
  await state(b,/SIMULACIÓN/);
  assert.ok(await focused(b));
  await b.screenshot({path:'dist/schermen/tunal-corte.png'});
  assert.deepEqual(runs.flatMap(r=>r.errors),[]);
  console.log('WebRTC: ±3 s, elección, retraso, reconexión, generación, cambio de anfitrión, corte y foco OK');
} finally { await Promise.all(runs.map(r=>r.close())); }