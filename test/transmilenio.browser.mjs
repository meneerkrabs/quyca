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
    await p.evaluate(() => {
      window.voz = {
        llamadas:[], local:true,
        getVoices() { return [{lang:'es-CO',localService:this.local}] },
        speak(frase) { this.llamadas.push(frase.lang); this.frase = frase; this.speaking = true },
        cancel() { this.llamadas.push('cancel'); this.speaking = false }
      }
      Object.defineProperty(window,'speechSynthesis',{value:voz})
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    })
    await hacer('recitar')
    assert.deepEqual(await p.evaluate(()=>voz.llamadas),['es-CO'])
    await p.keyboard.press('Escape')
    await p.waitForSelector('.tm3',{state:'detached'})
    assert.ok(await p.evaluate(()=>!quyca.ctx.player.busy && !quyca.ctx.transmilenio && document.activeElement.matches('.game-menu')))
    assert.equal(await p.evaluate(()=>enlaces.length),1)
    assert.deepEqual(await p.evaluate(()=>voz.llamadas),['es-CO','cancel'])
    const clave = 'quyca:tm:2:2:false:600'
    const abrir = async () => {
      await pulsar(p.locator('.game-menu'))
      await pulsar(boton('Bogotá · TransMilenio'))
      await p.waitForSelector('.tm3[open]')
    }
    const cerrar = async () => {
      await pulsar(p.locator('.tm3 header button'))
      await p.waitForSelector('.tm3',{state:'detached'})
    }
    const partida = await p.evaluate(k => {
      sessionStorage.setItem(k,'{')
      sessionStorage.setItem(k+'1','otro')
      return localStorage.getItem('quyca.test.game')
    },clave)
    await abrir()
    assert.match(await p.locator('.tm3 [role=alert]').innerText(),/dañado/)
    await pulsar(boton('Restablecer este viaje'))
    assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Cancelar')
    await foto('restablecer')
    await pulsar(boton('Cancelar'))
    assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),clave),'{')
    await pulsar(boton('Restablecer este viaje'))
    await pulsar(boton('Confirmar restablecimiento'))
    assert.equal((await estado()).fase,'anden')
    assert.deepEqual(await p.evaluate(k=>[localStorage.getItem('quyca.test.game'),sessionStorage.getItem(k+'1')],clave),[partida,'otro'])
    await p.evaluate(()=>{ voz.local=false })
    await hacer('esperar','subir','salir','recitar')
    assert.match(await p.locator('.tm3 .opciones').innerText(),/En mi ventana/)
    await cerrar()
    assert.deepEqual(await p.evaluate(()=>voz.llamadas),['es-CO','cancel'])
    const guardado = await p.evaluate(k=>{
      window.leer = Storage.prototype.getItem
      Storage.prototype.getItem = function(key) {
        if (key===k) throw Error('lectura')
        return leer.call(this,key)
      }
      return leer.call(sessionStorage,k)
    },clave)
    await abrir()
    assert.equal(await boton('Restablecer este viaje').count(),0)
    assert.ok(await p.locator('.tm3 [role=alert]').innerText())
    await cerrar()
    assert.equal(await p.evaluate(k=>{Storage.prototype.getItem=leer;return sessionStorage.getItem(k)},clave),guardado)
    await abrir()
    await hacer('avanzar','bajar','repetir','esperar','subir','salir')
    await p.evaluate(()=>{voz.local=true})
    await hacer('recitar')
    await p.evaluate(()=>{voz.frase.onend(); voz.speaking=true})
    await cerrar()
    assert.deepEqual(await p.evaluate(()=>voz.llamadas),['es-CO','cancel','es-CO'])
    await abrir()
    await hacer('avanzar','bajar','repetir','esperar','subir','salir','recitar')
    await cerrar()
    assert.deepEqual(await p.evaluate(()=>voz.llamadas),['es-CO','cancel','es-CO']) // voz ajena en curso
    await abrir()
    await p.evaluate(()=>{voz.speaking=false})
    await hacer('avanzar','bajar','repetir','esperar','subir','salir','recitar')
    await p.evaluate(()=>{voz.speaking=false;voz.pending=true})
    await cerrar()
    assert.deepEqual(await p.evaluate(()=>voz.llamadas.slice(-2)),['es-CO','cancel']) // aún no empezó
    assert.deepEqual(await p.evaluate(()=>quyca.errors),[])
    assert.deepEqual(errors,[])
  } finally { await close() }
}
