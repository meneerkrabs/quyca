import assert from 'node:assert/strict';
import { open } from './browser.mjs';

// Las pruebas de tomas verifican la cancelación de vídeo al salir de portada.
const peticionesDeVideo = [];
const { page, errors, close } = await open({
  mobile: true,
  beforeNavigation: async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    page.on('request', req => {
      if (/\/tomas\/[^/]+\.mp4$/.test(new URL(req.url()).pathname)) peticionesDeVideo.push(req.url());
    });
  },
});
const esperadas = [
  ['https://github.com/meneerkrabs/quyca/issues/new', '_blank', 'noopener,noreferrer'],
  ['https://www.openstreetmap.org/fixthemap', '_blank', 'noopener,noreferrer'],
];
try {
  const preparar = () => page.evaluate(() => {
    window.reportes = [];
    window.open = (...args) => { window.reportes.push(args); return null; };
  });
  const probar = async () => {
    await page.getByRole('button', { name: /^(Probleem melden|Reportar un problema)$/ }).click();
    const reporte = () => page.evaluate(() => window.reportes);
    assert.deepEqual(await reporte(), [], 'No abrir nada al mostrar las opciones');
    await page.getByRole('button', { name: /^(Fout in het spel|Error en el juego)$/ }).click();
    await page.getByRole('button', { name: /^(Fout op de echte kaart|Error en el mapa real)$/ }).click();
    assert.deepEqual(await reporte(), esperadas, 'No adjuntar ubicación, URL de partida ni datos privados');
  };
  await preparar();
  await page.evaluate(() => quyca.modules.game.menu());
  await probar();
  const url = new URL(page.url());
  url.searchParams.set('inicio', '1');
  await page.goto(url.href);
  await preparar();
  await probar();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^(Verhaal|Historia|Verdergaan met het verhaal|Continuar la historia)/ }).waitFor();
  assert.deepEqual(peticionesDeVideo, [], 'La portada estática no solicita vídeos');
  assert.deepEqual(errors, []);
} finally { await close(); }
