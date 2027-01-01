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
    await page.locator('.net-tunal summary').click();
  }
  const [a,b] = runs.map(r=>r.page);
  const mesh = () => Promise.all([a,b].map(p=>p.waitForFunction(()=>quyca.ctx.peers.size===1,null,{timeout:100000})));
  const state = (p,re) => p.locator('.net-tunal').getByText(re).waitFor({timeout:15000});
  const click = (p,name) => p.locator('.net-panel').getByRole('button',{name}).click({timeout:15000});
  await mesh();
  await click(b,/Enviar muestra/);
  await state(a,/Elegir emisor/);
  await state(a,/SIMULACIÓN/);
  await state(a,/Elegir emisor 1 · [2-9] s/);
  await click(a,/Elegir emisor/);
  for (const [i,p] of [a,b].entries()) {
    await state(p,/PRUEBA/);
    const text = await p.locator('.net-tunal').innerText();
    assert.ok(Number(text.match(/Antigüedad: (\d+)/)?.[1]) >= 2);
    await p.screenshot({path:`dist/schermen/tunal-red-${i}.png`});
  }
  await b.evaluate(()=>{
    const {net} = quyca.ctx, now=Date.now();
    net.direct(net.hostId,'tunal:offer',[1,'Portal Tunal','P1','Centro',now+120000,now-91000]);
  });
  await click(b,/Enviar muestra/);
  await state(a,/Elegir emisor 2/);
  await click(b,/^Salir$/);
  await state(a,/SIMULACIÓN/);
  assert.equal(await a.locator('.net-tunal button:visible').count(),0);
  await click(b,/^Conectar$/);
  await mesh();
  await click(b,/Enviar muestra/);
  await click(a,/Elegir emisor/);
  await state(b,/PRUEBA/);
  await click(a,/^Salir$/);
  await b.waitForFunction(()=>quyca.ctx.net.host && !quyca.ctx.peers.size);
  await state(b,/SIMULACIÓN/);
  assert.deepEqual(runs.flatMap(r=>r.errors),[]);
  console.log('WebRTC: elección, retraso, salida del emisor, reconexión y cambio de anfitrión OK');
} finally { await Promise.all(runs.map(r=>r.close())); }