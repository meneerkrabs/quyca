// El buscador inicial suma tiendas y museos sin retrasar los municipios. Índice mínimo local.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const s = await serve(0,'/quyca/');
const browser = await chromium.launch({channel:'chrome',args:['--use-mock-keychain']});
try {
  for (const viewport of [{width:390,height:844},{width:1280,height:720}]) {
    const page = await browser.newPage({viewport});
    const errores=[]; page.on('pageerror',e=>errores.push(e.message));
    let pedidos=0, modo='lento', soltar;
    const espera=new Promise(r=>(soltar=r));
    await page.route('**/capa/**',async r=>{
      pedidos++;
      if (modo==='lento') await espera;
      return r.fulfill({status:404});
    });
    await page.goto(s.url+'?test&inicio=1&lugares='+encodeURIComponent(s.url+'capa/'));
    await page.getByRole('button',{name:/^Naar een locatie/}).click();
    const input=page.getByRole('searchbox');
    assert.equal(pedidos,0,'Nada se descarga antes de buscar');
    await input.fill('me'); await page.waitForTimeout(600);
    assert.equal(pedidos,0,'Dos letras no bastan');
    await input.fill('4.6, -74.07'); await page.waitForTimeout(600);
    assert.equal(pedidos,0,'Las coordenadas no consultan');
    await input.fill('medellin');
    await page.getByRole('button',{name:/Medellín/}).first().waitFor({timeout:300});
    await page.waitForTimeout(600);
    assert.ok(pedidos>0);
    assert.ok(await page.getByRole('button',{name:/Medellín/}).first().isVisible(),'Municipio visible con la capa detenida');
    modo='falla'; soltar();
    await page.getByText(/Alleen plaatsen/).waitFor();
    assert.ok(await page.getByRole('button',{name:/Medellín/}).first().isEnabled());
    await input.fill('qqzzxx');
    await page.getByText(/Zoeken mislukt/).waitFor();
    assert.deepEqual(errores,[]);
    await page.close();
  }
  console.log('Búsqueda con capa lenta y caída correcta');
} finally {await browser.close();s.close();}
