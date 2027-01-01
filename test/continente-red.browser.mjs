import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const { page, errors, close } = await open({ query: 'test&sw=1&lugar=salento&nivel=medio', mobile: true });
try {
  await page.keyboard.press('m');
  const origen = await page.evaluate(() => quyca.ctx.player.x);
  await page.route('**/t-741_45.tesela', (route) => route.fulfill({ status: 404 }));
  await page.getByText('Bogotá', { exact: true }).click();
  await page.getByText('Reis mislukt. Je blijft hier.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => quyca.ctx.player.x), origen);
  await page.keyboard.press('Escape');
  const vecino = '**/t-755_46.tesela';
  // Retener la descarga al llegar; el controlador real debe detenerse antes de la frontera.
  let soltar;
  const espera = new Promise((resolve) => (soltar = resolve));
  await page.route(vecino, async (route) => {
    await espera;
    await route.continue().catch(() => {});
  });
  const mover = async (x, z) =>
    page.evaluate(
      ({ x, z }) => {
        const { ctx } = quyca;
        ctx.paused = true;
        Object.assign(ctx.player, { x, z, yaw: -Math.PI / 2, speed: 0, vehicle: 'motor' });
      },
      { x, z },
    );
  const volver = async () => {
    await mover(699908, 985427);
    await page.waitForFunction(() => !quyca.ctx.world.tiles.has('-755_46'));
  };
  const borde = async () => {
    await mover(707719, 982504);
    await page.waitForFunction(
      () => quyca.ctx.world.listo(707719, 982504) && quyca.ctx.world.tiles.has('-755_46'),
    );
  };
  await borde();
  await page.keyboard.down('w');
  const parado = await page.evaluate(() => {
    const { ctx, step } = quyca;
    ctx.paused = false;
    for (let i = 0; i < 140; i++) step(0.1);
    ctx.paused = true;
    return { x: ctx.player.x, speed: ctx.player.speed, esperando: ctx.world.esperando };
  });
  console.log('Frenado', parado);
  assert.ok(parado.x > 707740 && parado.x < 707749.76 && parado.speed === 0 && parado.esperando);
  await page.keyboard.up('w');
  await volver();
  soltar();
  await page.unroute(vecino);
  for (const modo of ['404', 'daño', 'sin red']) {
    await page.route(vecino, async (route) => {
      if (modo === '404') return route.fulfill({ status: 404 });
      if (modo === 'sin red') return route.abort('internetdisconnected');
      const res = await route.fetch(),
        b = await res.body();
      b[150] ^= 1;
      return route.fulfill({ body: b });
    });
    await borde();
    await page.waitForFunction(() => !!quyca.ctx.world.tiles.get('-755_46')?.error);
    const estado = await page.evaluate(() => {
      const w = quyca.ctx.world;
      return [w.listo(707760, 982504), w.listo(707719, 982504), w.tiles.get('-755_46').error];
    });
    console.log(modo, estado);
    assert.deepEqual(estado.slice(0, 2), [false, true]);
    await volver();
    await page.unroute(vecino);
  }
  await borde();
  await page.waitForFunction(() => quyca.ctx.world.listo(707760, 982504));
  await volver();
  await page.context().setOffline(true);
  await borde();
  await page.waitForFunction(() => quyca.ctx.world.listo(707760, 982504));
  await page.context().setOffline(false);
  assert.deepEqual(
    errors.filter((e) => !e.includes('t-755_46.tesela') && !e.includes('t-741_45.tesela')),
    [],
  );
} finally {
  await close();
}
