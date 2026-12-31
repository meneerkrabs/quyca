import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen', { recursive:true });
for (const mobile of [false,true]) {
  const { page, errors, close } = await open({ mobile, query:'test&taal=es' });
  const foto = async nombre => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.screenshot({path:`dist/schermen/plaza-${nombre}-${mobile?'movil':'pc'}.png`});
  };
  try {
    const entrar = async () => {
      await page.locator('.game-menu').click();
      await page.getByRole('button',{name:'Bogotá · Plaza de Bolívar'}).click();
      await page.locator('.plaza-volver').waitFor();
    };
    await entrar();
    const isla = () => page.evaluate(() => {
      const {x,z,mode,vehicle} = quyca.ctx.player;
      return {x,z,mode,vehicle};
    });
    const antes = await isla();
    await foto('entrada');
    const info = await page.evaluate(() => quyca.info);
    assert.ok(info.calls > 2 && info.calls <= 120 && info.triangles < 600000,JSON.stringify(info));
    console.log({mobile,info});
    if (mobile) {
      const gas = page.locator('.drive-gas');
      await gas.scrollIntoViewIfNeeded();
      const {x,y} = await gas.boundingBox();
      await page.mouse.move(x+18,y+28);
      await page.mouse.down();
    } else await page.keyboard.down('w');
    await page.waitForFunction(() => quyca.ctx.plaza.p.x > -14.5);
    if (mobile) await page.mouse.up(); else await page.keyboard.up('w');
    const subida = await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      const y = plaza.camera.position.y;
      input.throttle = 1;
      for (let i=0; i<70 && plaza.p.x < -10; i++) plaza.update(.05);
      input.throttle = 0;
      return plaza.camera.position.y-y;
    });
    assert.ok(subida>.12);
    assert.match(await page.locator('.plaza-voz').innerText(),/mpanada/);
    await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      input.lookX = -1.28;
      input.lookY = .16;
      plaza.update(0);
      input.lookX = input.lookY = 0;
    });
    await foto('venta');
    await page.evaluate(() => {
      const {plaza,input} = quyca.ctx;
      input.lookX = 1.28;
      input.lookY = -.16;
      plaza.update(0);
      input.lookX = input.lookY = 0;
      input.throttle = 1;
      for (let i=0;i<25;i++) plaza.update(.1);
      input.throttle = 0;
      input.lookX = -Math.PI/2;
      plaza.update(0);
      input.lookX = 0;
    });
    await foto('balcones');
    assert.deepEqual(await isla(),antes);
    await page.locator('.plaza-volver').click();
    await page.waitForFunction(() => !quyca.ctx.plaza && !quyca.ctx.player.busy);
    assert.deepEqual(await isla(),antes);
    await entrar();
    assert.equal(await page.evaluate(() => quyca.ctx.plaza.p.x),-16);
    await page.keyboard.press('Escape');
    await page.locator('.game-menu').waitFor();
    assert.deepEqual([...errors,...await page.evaluate(() => quyca.errors)],[]);
  } finally { await close(); }
}
