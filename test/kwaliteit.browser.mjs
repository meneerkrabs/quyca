import assert from 'node:assert/strict';
import { open } from './browser.mjs';
// La resolución adaptable (#44) solo cambia el lienzo de WebGL. El texto de la interfaz es DOM:
// su tamaño en píxeles CSS, su fuente y el devicePixelRatio no se mueven cuando baja la resolución.
for (const mobile of [false, true]) {
  const { page, errors, close } = await open({ mobile });
  try {
    const r = await page.evaluate(async () => {
      const { ctx } = quyca, { gfx, renderer } = ctx, canvas = renderer.domElement, hud = document.querySelector('#hud');
      const visible = (e) => e.children.length === 0 && e.textContent.trim().length > 1 && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden';
      const texto = [...hud.querySelectorAll('*')].find(visible) ?? [...document.querySelectorAll('body *')].find(visible);
      const medir = () => {
        const css = getComputedStyle(texto), box = texto.getBoundingClientRect();
        return { ratio: renderer.getPixelRatio(), dpr: devicePixelRatio, font: css.fontSize, zoom: css.zoom, ancho: box.width, alto: box.height,
          cssW: canvas.clientWidth, cssH: canvas.clientHeight, bufferW: canvas.width, bufferH: canvas.height };
      };
      const antes = medir();
      // Lo mismo que hace el controlador al ir lento: bajar la resolución, aplicada por el monitor
      // en el cuadro siguiente (bucle de animación activo). En modo prueba el escritorio ya está al mínimo
      // de su perfil, así que se baja desde el valor actual.
      gfx.ratio = +(antes.ratio - 0.3).toFixed(2);
      await new Promise((hecho) => requestAnimationFrame(() => requestAnimationFrame(hecho)));
      const despues = medir();
      return { texto: texto.textContent.trim().slice(0, 40), antes, despues };
    });
    console.log(mobile ? 'móvil' : 'escritorio', JSON.stringify(r));
    assert.ok(r.antes.ratio > r.despues.ratio, 'la resolución del lienzo baja');
    assert.ok(r.despues.bufferW < r.antes.bufferW && r.despues.bufferH < r.antes.bufferH, 'solo el búfer de dibujo se hace más pequeño');
    assert.equal(r.despues.cssW, r.antes.cssW, 'el lienzo conserva su tamaño en pantalla');
    assert.equal(r.despues.cssH, r.antes.cssH, 'el lienzo conserva su alto en pantalla');
    assert.equal(r.despues.dpr, r.antes.dpr, 'el devicePixelRatio no cambia');
    assert.equal(r.despues.font, r.antes.font, 'la fuente del texto de la interfaz no cambia');
    assert.equal(r.despues.ancho, r.antes.ancho, 'el texto conserva su ancho en pantalla');
    assert.equal(r.despues.alto, r.antes.alto, 'el texto conserva su alto en pantalla');
    assert.deepEqual([...errors, ...await page.evaluate(() => quyca.errors)], []);
  } finally { await close(); }
}
