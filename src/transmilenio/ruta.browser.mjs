import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const dir = process.env.TM_CAPTURAS || 'dist/schermen'
await mkdir(dir, { recursive: true })
const bundle = await build({ entryPoints:['src/transmilenio/index.js'], bundle:true, globalName:'tm', write:false })
const args = ['--enable-unsafe-swiftshader']
if (process.env.TM_SWIFT === '1') args.push('--use-angle=swiftshader')
const browser = await chromium.launch({ channel:'chrome', args })
try {
  for (const [width,height] of [[1280,720],[390,844]]) {
    const p = await browser.newPage({ viewport:{width,height}, hasTouch:width < 500 })
    const errores = []
    p.on('pageerror', e => errores.push(e.message))
    await p.route('**/*', route => route.fulfill({ contentType:'text/html', body:`<!doctype html><meta charset=utf-8>
      <button id="abrir">Bogotá</button><script>${bundle.outputFiles[0].text}
      window.cierres=[]
      const interfaz=tm.create({ t:(nl,es)=>es }, enlace=>cierres.push([enlace,document.activeElement.id,!!document.querySelector('dialog')]))
      abrir.onclick=()=>window.panel=interfaz.open()</script>` }))
    const actuar = async a => {
      const b = p.locator(`[data-a="${a}"]`)
      const antes = await p.evaluate(() => panel.estado().revision)
      await (width < 500 ? b.tap() : b.click())
      if (!await p.locator('[role=alert]').innerText()) {
        assert.equal(await p.evaluate(() => panel.estado().revision), antes + 1, a)
      }
      assert.ok(await p.evaluate(() => document.activeElement?.closest('dialog') !== null))
    }
    async function foto(nombre) {
      const medidas = await p.evaluate(() => {
        const d = document.querySelector('dialog')
        const cajas = [...d.querySelectorAll('button,svg')].map(b => b.getBoundingClientRect())
        return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight,
          cajas.some((a,i) => cajas.slice(i+1).some(b => a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom))]
      })
      console.log(width,nombre,medidas)
      await p.screenshot({path:`${dir}/ruta3-${width}-${nombre}.png`})
      assert.deepEqual(medidas,[0,0,false])
    }
    await p.goto('https://viaje.invalid/')
    if (process.env.TM_SWIFT === '1') {
      const renderer = await p.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl')
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
      })
      console.log(renderer)
      assert.match(renderer,/SwiftShader/i)
    }
    await p.click('#abrir')
    await p.keyboard.press('Enter')
    await foto('anden')
    for (const a of ['subir','salir','ventana','pedir','recitar']) await actuar(a)
    await foto('bus')
    await p.evaluate(() => {
      window.original = Storage.prototype.setItem
      Storage.prototype.setItem = () => { throw Error('sin espacio') }
    })
    await actuar('comprar')
    assert.equal(await p.evaluate(() => panel.estado().fichas),3)
    assert.ok(await p.locator('[role=alert]').innerText())
    await p.evaluate(() => { Storage.prototype.setItem = window.original })
    await actuar('comprar')
    await actuar('seguir')
    await p.reload()
    await p.click('#abrir')
    assert.equal(await p.evaluate(() => panel.estado().fichas),1)
    assert.equal(await p.locator('[data-a=seguir]').count(),0)
    for (const a of ['avanzar','levantar','salir','avanzar','bajar']) await actuar(a)
    assert.equal(await p.evaluate(() => panel.transbordo().desde),'Portal Tunal')
    await foto('portal')
    assert.deepEqual(await p.evaluate(() => cierres),[])
    await p.evaluate(() => { panel.close(); panel.close() })
    await p.waitForSelector('dialog',{state:'detached'})
    assert.deepEqual(await p.evaluate(() => cierres),[[{desde:'Portal Tunal',destino:'TransMiCable'},'abrir',false]])
    await p.click('#abrir')
    await actuar('repetir')
    for (const a of ['esperar','subir','salir','vender','guardar','avanzar','salir','vender']) await actuar(a)
    assert.equal(await p.evaluate(() => panel.estado().arepas),0)
    assert.equal(await p.evaluate(() => panel.estado().fichas),5)
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog',{state:'detached'})
    assert.deepEqual(await p.evaluate(() => cierres[1]),[null,'abrir',false])
    assert.equal(await p.evaluate(() => document.activeElement.id),'abrir')
    assert.deepEqual(errores,[])
    await p.close()
  }
} finally { await browser.close() }
