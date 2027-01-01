import { open } from './browser.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const dir = process.env.TM_CAPTURAS || 'dist/schermen'
await mkdir(dir, { recursive: true })
for (const mobile of [false,true]) {
  const {page:p, errors, close} = await open({mobile,query:'test&manual&taal=es&net=1'})
  try {
    p.setDefaultTimeout(12000)
    const width = p.viewportSize().width
    const pulsar = b => mobile ? b.tap() : b.click()
    const boton = name => p.getByRole('button',{name,exact:true})
    const estado = () => p.evaluate(() => quyca.ctx.transmilenio.estado())
    const foto = async nombre => {
      const medidas = await p.evaluate(() => {
        const d = document.querySelector('dialog[open]')
        const cajas = [...d.querySelectorAll('button,svg')].map(b => b.getBoundingClientRect())
        return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight,
          cajas.some((a,i) => cajas.slice(i+1).some(b => a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom))]
      })
      console.log(width,nombre,medidas)
      await p.screenshot({path:`${dir}/ruta3-${width}-${nombre}.png`})
      assert.deepEqual(medidas,[0,0,false])
    }
    async function entrar() {
      const pos = await p.evaluate(() => {
        const {ctx} = quyca
        ctx.bus.emit('vehicle',{vehicle:'voet'})
        window.enlaces=[]
        ctx.bus.on('transmilenio:anden', e=>enlaces.push([e.portal,ctx.player.mode,!!ctx.player.busy,!!ctx.transmilenio,!!document.querySelector('.tm3')]))
        return [ctx.player.x,ctx.player.z]
      })
      await pulsar(p.locator('.game-menu'))
      await pulsar(boton('Bogotá · TransMilenio'))
      await p.waitForSelector('.tm3[open]')
      return pos
    }
    async function hacer(...ids) {
      for (const id of ids) {
        const antes = await estado()
        await pulsar(p.locator(`.tm3 [data-a="${id}"]`))
        if (!await p.locator('.tm3 [role=alert]').innerText()) assert.equal((await estado()).revision,antes.revision+1,id)
        assert.ok(await p.evaluate(() => !!document.activeElement?.closest('.tm3')))
      }
    }
    await pulsar(p.locator('.game-menu'))
    assert.equal(await boton('Bogotá · TransMilenio').count(),0)
    await p.keyboard.press('Escape')
    await entrar()
    await p.keyboard.press('Enter')
    await foto('anden')
    await hacer('subir','salir','ventana','pedir','recitar')
    await foto('bus')
    await p.evaluate(() => {
      window.original = Storage.prototype.setItem
      Storage.prototype.setItem = function(k,v) {
        if (k.startsWith('quyca:tm:')) throw Error('sin espacio')
        return original.call(this,k,v)
      }
    })
    await hacer('comprar')
    assert.equal((await estado()).fichas,3)
    assert.ok(await p.locator('.tm3 [role=alert]').innerText())
    await p.evaluate(() => { Storage.prototype.setItem = original })
    await hacer('comprar','seguir')
    await p.reload({timeout:90000})
    await p.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000})
    const pos = await entrar()
    assert.equal((await estado()).fichas,1)
    assert.equal(await p.locator('[data-a=seguir]').count(),0)
    await p.keyboard.press('b')
    await p.keyboard.press('p')
    await p.evaluate(()=>quyca.step(3))
    await hacer('avanzar','levantar','salir','avanzar')
    assert.match(await p.locator('.tm3 [role=status]').first().innerText(),/Parque/)
    await foto('parque')
    await hacer('salir','avanzar','bajar')
    await foto('portal')
    assert.deepEqual(await p.evaluate(()=>enlaces),[])
    await pulsar(boton('Ir a TransMiCable'))
    await p.waitForSelector('.tm3',{state:'detached'})
    assert.deepEqual(await p.evaluate(()=>enlaces),[['Tunal','voet',false,false,false]])
    assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Bogotá · TransMiCable')
    await p.keyboard.press('Enter')
    await pulsar(boton('Caminar al andén'))
    await pulsar(boton('Subir · Juan Pablo II'))
    await foto('cabina')
    for (const destino of ['Juan Pablo II','Tunal']) {
      if (destino==='Tunal') await pulsar(boton('Subir · Tunal'))
      await pulsar(boton('Partir'))
      await p.evaluate(()=>quyca.step(9))
      assert.equal(await p.locator('.cable span').innerText(),destino)
    }
    await foto('regreso')
    await pulsar(boton('Volver a la isla'))
    assert.deepEqual(await p.evaluate(()=>[quyca.ctx.player.x,quyca.ctx.player.z]),pos)
    assert.ok(await p.evaluate(()=>!quyca.ctx.player.busy && !quyca.ctx.cable && document.activeElement.matches('.game-menu')))
    await pulsar(p.locator('.game-menu'))
    await pulsar(boton('Bogotá · TransMilenio'))
    await p.waitForSelector('.tm3[open]')
    await hacer('repetir','esperar','subir','salir','vender','guardar','avanzar','salir','vender')
    assert.equal((await estado()).arepas,0)
    assert.equal((await estado()).fichas,5)
    await p.keyboard.press('Escape')
    await p.waitForSelector('.tm3',{state:'detached'})
    assert.ok(await p.evaluate(()=>!quyca.ctx.player.busy && !quyca.ctx.transmilenio && document.activeElement.matches('.game-menu')))
    assert.equal(await p.evaluate(()=>enlaces.length),1)
    assert.deepEqual(await p.evaluate(()=>quyca.errors),[])
    assert.deepEqual(errors,[])
  } finally { await close() }
}
