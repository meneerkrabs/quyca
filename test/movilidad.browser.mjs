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
    await page.locator('.police-panel button:visible').first().click();
    assert.equal(await page.evaluate(()=>quyca.ctx.player.mode),'voet');
    assert.deepEqual(errors,[]);
  } finally { await close(); }
}
