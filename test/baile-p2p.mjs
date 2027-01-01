// Tres mundos completos, con señalización real y salida de dos participantes.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';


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
      ctx.bus.emit('vehicle', { vehicle: 'voet' });
      ctx.bus.emit('teleport', quyca.modules.baile.spot);
    });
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
  const click = (p, name) => p.locator('.baile-panel').getByRole('button', { name, exact: typeof name === 'string' }).click({ timeout: 8000 });
  const invite = async () => {
    await a.evaluate(() => quyca.modules.baile.open());
    await click(a, /^Salsa/);
    await click(a, 'En grupo');
    assert.equal(await a.evaluate(() => quyca.modules.baile.dancing), false);
  };
  const yes = async () => {
    await click(b, 'Sí');
    await a.waitForFunction(() => document.querySelector('.baile-panel').innerText.includes('Mar: Sí'));
    for (const p of [a,b]) assert.equal(await p.evaluate(() => quyca.modules.baile.dancing), false);
  };
  const closed = p => p.waitForFunction(() => document.querySelector('.baile-panel').hidden && !quyca.ctx.paused);
  for (const caso of ['no', 'anticipado', 'silencio', 'todos']) {
    await invite();
    await yes();
    if (caso === 'no') await click(c, 'No');
    if (caso === 'anticipado') await click(a, 'Empezar');
    if (caso === 'todos') await click(c, 'Sí');
    await all(closed);
    const estados = await all(p => p.evaluate(() => quyca.modules.baile.state()));
    assert.equal(estados[2] !== null, caso === 'todos');
    for (const e of estados.filter(Boolean)) {
      assert.equal(e.how, 'grupo');
      assert.equal(e.group.length, caso === 'todos' ? 2 : 1);
      assert.equal(e.inicio, estados[0].inicio);
    }
    assert.ok(estados[0] && estados[1]);
    await all(p => p.evaluate(() => quyca.modules.baile.stop()));
  }
  await invite();
  await click(b, 'No');
  await click(c, 'No');
  await click(a, 'Solo');
  assert.equal(await a.evaluate(() => quyca.modules.baile.state().how), 'solo');
  await a.evaluate(() => quyca.modules.baile.stop());
  await invite();
  await yes();
  await a.evaluate(() => quyca.modules.net.session.leave());
  await all(closed);
  for (const { page, errors } of runs) {
    assert.equal(await page.evaluate(() => quyca.modules.baile.dancing), false);
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
  }
  console.log('Grupo: rechazo, inicio anticipado, silencio, unanimidad, solo y salida');
} finally { await Promise.all(runs.map(r => r.close())); }
