import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';
for (const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&manual&taal=es&net=1'});
  try {
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const menu=page.locator('.game-menu');
    // Espera a que el bus pare en una parada y pon al jugador junto a la puerta.
    const ready = await page.evaluate(() => {
      const { ctx, step, modules } = quyca;
      ctx.renderer.setAnimationLoop(null);
      // Junto a la primera parada de la vía, fuera del carril.
      const stop = ctx.life.line.served[1].find((s) => !s.estimated) ?? ctx.life.line.served[1][0];
      ctx.bus.emit('teleport', { x: stop.x, z: stop.z, yaw: 0 });
      step(5);
      let bus, waited = 0;
      while (!(bus = [...ctx.dynamic.values()].find((a) => a.kind === 'bus' && a.dwell > 0)) && waited++ < 9000) step(1 / 60);
      if (!bus) return { fail: 'el bus no paró', buses: ctx.life.near(ctx.player.x, ctx.player.z, 1e6, 'bus').length, served: ctx.life.line.served[1].length };
      const d = modules.bus.door(bus);
      Object.assign(ctx.player, { busy: false, mode: 'voet', vehicle: 'voet' });
      ctx.bus.emit('teleport', { x: d.x - bus.dz * 1.5, z: d.z + bus.dx * 1.5, yaw: 0 });
      step(2);
      return { door: d, canBoard: modules.bus.canBoard(), stop: bus.stop?.id, estimated: bus.stop?.estimated ?? false, player: { x: ctx.player.x, z: ctx.player.z } };
    });
    console.log(mobile ? 'mobiel' : 'desktop', ready);
    assert.ok(!ready.fail, JSON.stringify(ready));
    assert.ok(ready.canBoard, 'se puede subir junto a la puerta con las puertas abiertas');
    const regreso=async()=>{
      assert.deepEqual(await page.evaluate(()=>{
        const {player:p,cable,plaza}=quyca.ctx;
        return [{x:p.x,z:p.z},!!(p.busy||cable||plaza),!!quyca.modules.bus.canBoard()];
      }),[ready.player,false,true]);
    };
    await menu.click();
    await click('Bogotá · Plaza de Bolívar');
    await page.locator('.plaza-muro').waitFor();
    await page.locator('.plaza-cerro').click();
    await page.locator('.cerro [data-id=pie]').click();
    await page.keyboard.press('Escape');
    await page.locator('.plaza-volver').click();
    await regreso();
    await menu.click();
    await click('Bogotá · TransMiCable');
    await click('Caminar al andén');
    for (const destino of ['Juan Pablo II','Tunal']) {
      await click('Subir · '+destino);
      await click('Partir');
      await page.evaluate(()=>quyca.step(9));
      assert.equal(await page.locator('.cable span').innerText(),destino);
    }
    await click('Volver a la isla');
    await regreso();
    assert.deepEqual([...errors,...await page.evaluate(()=>quyca.errors)],[]);
  } finally {await close();}
}
