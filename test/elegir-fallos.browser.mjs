// Ni un módulo que no llega ni un almacenamiento bloqueado dejan al jugador encerrado.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { fresh } from '../src/game/state.js';
const s = await serve(0,'/quyca/');
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-mock-keychain']});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const boton = name => page.getByRole('button',{name}).first();
  const listo = () => page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:60000});
  const guardado = () => page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const partida = JSON.stringify({...fresh(),story:2,ride:'motor',cash:123456,job:{kind:'taxi',time:0,loaded:false,hits:0,sunday:false}});
  await page.goto(s.url+'?test&inicio=1');
  await page.evaluate(p=>localStorage.setItem('quyca.test.game',p),partida);
  const antes = await guardado();

  let fallos = 0;
  // El nombre del módulo cambia en cada construcción: buscar el que publica window.quyca.
  const textos = readdirSync('dist').filter(f=>f.endsWith('.js')).map(f=>[f,readFileSync('dist/'+f,'utf8')]);
  const [archivo,...otros] = textos.filter(([,t])=>/window\.quyca\s*=/.test(t) && t.includes('webglcontextlost')).map(([f])=>f);
  assert.ok(archivo && !otros.length,'Un solo módulo principal');
  const modulo = '**/'+archivo;
  await page.route(modulo,r=>{fallos++;return r.fulfill({status:404});});
  await page.goto(s.url+'?test&lugar=bogota');
  await boton(/^Opnieuw proberen$/).waitFor({timeout:15000});
  assert.ok(fallos>0,'El módulo del juego falló de verdad');
  for (const b of [boton(/^Opnieuw proberen$/),boton(/^Naar het startscherm$/)]) assert.ok((await b.boundingBox()).height>=44);
  await boton(/^Naar het startscherm$/).click();
  await boton(/Verdergaan met het verhaal/).waitFor();
  assert.equal(await guardado(),antes);
  await page.goto(s.url+'?test&lugar=bogota');
  await boton(/^Opnieuw proberen$/).waitFor({timeout:15000});
  await page.unroute(modulo);
  await boton(/^Opnieuw proberen$/).click();
  await listo();

  // En el continente, sin poder escribir: la historia guardada sigue igual y se puede volver.
  const historia = () => page.evaluate(()=>localStorage.getItem('quyca.test.game'));
  const previa = await historia();
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('cuota')};});
  await boton(/^Menu$/).click();
  await boton(/Verdergaan met het verhaal/).click();
  await page.getByText(/Opslaan mislukt/).first().waitFor();
  assert.ok(await page.evaluate(()=>!!quyca.ctx.world.tiles),'Primero se queda y avisa');
  assert.equal(await historia(),previa);
  await boton(/^Vertrekken zonder deze plek te bewaren$/).click({timeout:5000});
  await page.waitForURL(/regreso=1/);
  await listo();
  const v = await page.evaluate(()=>{const {story,cash,ride,job}=quyca.modules.game.state;return {story,cash,ride,job:job?.kind};});
  assert.deepEqual(v,{story:2,cash:123456,ride:'motor',job:'taxi'});
  console.log('Salidas correctas',v);
} finally {await browser.close();s.close();}
