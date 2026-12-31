// Prueba adicional con dos mundos completos y señalización real: node test/interiors-p2p.mjs
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { shops } from '../src/interiors/rules.js';

const runs = [];
try {
  let hash = '';
  for (const name of ['Sol','Mar']) {
    const run = await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const { page } = run;
    await page.evaluate(([x,z,yaw]) => {
      const {ctx} = quyca;
      ctx.setLang('es');
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x,z:z+1.6,yaw});
    },shops[0].puerta);
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(() => quyca.ctx.net.id !== 'ik');
    hash = new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
    await page.keyboard.press('f');
    await page.waitForFunction(() => quyca.ctx.interiors.visit?.crowd);
  }
  const [a,b] = runs.map(run => run.page);
  await a.keyboard.down('w');
  await a.waitForFunction(() => quyca.ctx.interiors.visit.z < -2);
  await a.keyboard.up('w');
  await Promise.all([a,b].map(page => page.waitForFunction(() => {
    const {ctx} = quyca;
    return ctx.peers.size === 1 && ctx.interiors.visiting([...ctx.peers.keys()][0]) &&
      ctx.interiors.visit.scene.children.filter(m=>m.name==='people' && m.visible && m.material.transparent).some(m=>m.count===4);
  },null,{timeout:90000})));
  console.log('Dos jugadores, cuatro personas visibles por sala');
  await a.keyboard.down('s');
  await a.waitForFunction(() => !quyca.ctx.player.busy);
  await a.keyboard.up('s');
  await b.waitForFunction(() => !quyca.ctx.interiors.visiting([...quyca.ctx.peers.keys()][0]));
  for(const {page,errors} of runs) {
    assert.deepEqual(await page.evaluate(() => quyca.errors),[]);
    assert.deepEqual(errors,[]);
  }
} finally { await Promise.all(runs.map(run => run.close())); }
