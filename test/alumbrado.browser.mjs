import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const {page,close,errors}=await open({query:'test&hora=21&nivel=medio'});
try {
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
  const panel=page.locator('.drive-cabina');
  assert.equal(await panel.count(),0);
  await page.evaluate(()=>{
    const {ctx}=quyca;
    if (Math.abs(ctx.clock.hours-21)>.5) throw Error('Hora de inicio incorrecta');
    Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto'});
  });
  await page.keyboard.press('c');
  await panel.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('quyca.test.vista')),'cabina');
  await page.evaluate(()=>{quyca.ctx.player.vehicle='motor';});
  await panel.waitFor({state:'hidden'});
  await page.evaluate(()=>{quyca.ctx.player.vehicle='taxi';});
  await panel.waitFor({state:'visible'});
  await page.keyboard.press('c');
  await panel.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('quyca.test.vista')),'exterior');
  assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
  assert.deepEqual(errors,[]);
} finally { await close(); }
