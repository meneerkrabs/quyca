import assert from 'node:assert/strict';
import { open } from './browser.mjs';
// Si falta la primera tesela, el jugador puede reintentar o volver sin tocar sus partidas.
const { page, close } = await open({ query: 'test&nivel=medio', mobile: true });
try {
  const url = new URL(page.url());
  url.searchParams.set('lugar', 'bogota');
  await page.evaluate(() => {
    localStorage.setItem('quyca.prueba.a', JSON.stringify({ cash: 85000 }));
    localStorage.setItem('quyca.prueba.b', JSON.stringify({ x: 1, z: 2 }));
  });
  const guardado = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  const faltante = '**/t-741_45.tesela';
  await page.route(faltante, (route) => route.fulfill({ status: 404 }));
  await page.goto(url.href);
  const otra = page.getByRole('button', { name: /^(Opnieuw proberen|Reintentar)$/ });
  const volver = page.getByRole('button', { name: /^(Terug naar San Andrés|Volver a San Andrés)$/ });
  await otra.waitFor({ timeout: 20000 });
  for (const b of [otra, volver]) {
    const r = await b.boundingBox();
    assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= page.viewportSize().width, 'Botón táctil visible');
  }
  await page.screenshot({ path: 'dist/schermen/continente-recuperar.png' });
  const antes = await guardado();
  await otra.click();
  await otra.waitFor({ timeout: 20000 });
  assert.equal(await guardado(), antes, 'Reintentar no toca lo guardado');
  const previo = await guardado();
  // Conservar el estado inmediatamente posterior al clic, antes de que arranque la isla.
  await page.addInitScript(() => (window.alLlegar = JSON.stringify(Object.entries(localStorage).sort())));
  await volver.click();
  await page.waitForFunction(() => window.quyca && !window.quyca.ctx.world.tiles, null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.alLlegar), previo, 'Volver no toca lo guardado');
  assert.ok(!new URL(page.url()).searchParams.has('lugar'));
  // Al final: una tesela descargada queda en caché y ya no puede faltar.
  await page.goto(url.href);
  await otra.waitFor({ timeout: 20000 });
  await page.unroute(faltante);
  await otra.click();
  await page.waitForFunction(() => window.quyca?.ctx.world.tiles, null, { timeout: 30000 });
  console.log('Recuperación correcta');
} finally {
  await close();
}
