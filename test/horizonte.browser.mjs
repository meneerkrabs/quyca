import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { carpeta } from './horizonte/capturas.mjs';
import { join } from 'node:path';

const dist = fileURLToPath(new URL('../dist/',import.meta.url));
async function inventario() {
  const entradas = await readdir(dist,{recursive:true,withFileTypes:true});
  const hash = createHash('sha256');
  for (const e of entradas.map(e => ({ruta:join(e.parentPath,e.name),archivo:e.isFile()}))
    .sort((a,b) => a.ruta.localeCompare(b.ruta))) {
    hash.update(JSON.stringify([e.ruta,e.archivo]));
    if (e.archivo) hash.update(createHash('sha256').update(await readFile(e.ruta)).digest());
  }
  return hash.digest('hex');
}
const antes = await inventario();

const raiz = new URL('./horizonte/', import.meta.url);
await access(new URL('index.html',raiz));
const swift = process.argv.includes('--swiftshader');
const dir = await carpeta(process.env.SOL_CAPTURAS);
console.log('Capturas:',dir);
const browser = await chromium.launch({channel:'chrome', args:['--use-mock-keychain','--enable-unsafe-swiftshader',
  ...(swift ? ['--use-angle=swiftshader'] : [])]});
try {
  for (const mobile of [false,true]) {
    const viewport = mobile ? {width:390,height:844} : {width:1280,height:720};
    const page = await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,timezoneId:'Asia/Tokyo'});
    const errores = [];
    page.on('pageerror', e => errores.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const archivo = url.pathname.slice(1);
      if (url.origin !== 'http://localhost' || !['index.html','sol.mjs','perfil.json','juego.mjs'].includes(archivo)) {
        errores.push(url.href);
        return route.abort();
      }
      return route.fulfill({path:fileURLToPath(new URL(archivo,raiz))});
    });
    await page.goto('http://localhost/index.html');
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
    });
    if (swift) assert.match(renderer,/SwiftShader/);
    const mes = page.locator('select'), mensaje = page.locator('[role=status]');
    const pulsar = async id => mobile ? page.tap(id) : page.click(id);
    assert.equal(await mes.locator('option').count(),12);
    await pulsar('#falsa');
    assert.match(await mensaje.innerText(), /etiqueta/);
    const posiciones = new Set();
    for (let i=1;i<=12;i++) {
      await mes.selectOption(String(i));
      posiciones.add(await page.locator('#calculo').innerText());
    }
    assert.equal(posiciones.size,12);
    assert.match(await page.locator('#calculo').innerText(),/07:03/);
    await mes.selectOption('6');
    await pulsar('#posible');
    assert.match(await mensaje.innerText(),/intervalos/);
    await pulsar('#falsa');
    assert.match(await mensaje.innerText(),/Fecha descartada/);
    const medidas = await page.evaluate(() => {
      const [a,b] = [...document.querySelectorAll('figure')].map(e=>e.getBoundingClientRect());
      return [document.body.scrollWidth,document.querySelector('[role=status]').getBoundingClientRect().bottom,
        a.right<=b.left || a.bottom<=b.top];
    });
    console.log(viewport,renderer,medidas);
    assert.ok(medidas[0]<=viewport.width && medidas[1]<=viewport.height && medidas[2]);
    await page.screenshot({path:`${dir}/solar-${viewport.width}-${swift?'swift':'normal'}.png`});
    await pulsar('#otra');
    await mes.selectOption('3');
    await pulsar('#falsa');
    assert.match(await mensaje.innerText(),/superponen/);
    await pulsar('#posible');
    assert.match(await mensaje.innerText(),/Ambigua/);
    assert.deepEqual(errores,[]);
    await page.route('**/perfil.json', route => route.fulfill({status:404,body:''}));
    await page.reload();
    assert.match(await mensaje.innerText(),/Sin datos/);
    assert.equal(await mes.locator('option').count(),0);
    await pulsar('#falsa');
    assert.match(await mensaje.innerText(),/Sin datos/);
    await page.close();
  }
} finally { await browser.close(); }
assert.equal(await inventario(),antes,'El laboratorio modificó dist');
console.log('dist sin cambios:',antes);
