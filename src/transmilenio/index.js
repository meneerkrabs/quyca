import { viaje, acciones, estaciones, transbordo, ejemplo } from './viaje.js'
import { escena } from './escena.js'
export { transbordo, horario } from './viaje.js'

const cuento = 'En mi ventana cabe un cerro. Cuando el bus gira, se lo presto al vecino.'
const estilo = `
dialog.tm3 { box-sizing:border-box; width:min(740px,96vw); max-width:none; max-height:96dvh; padding:16px; border:0; border-radius:16px; color:#152d3b; background:#fff9ed; font:16px/1.35 system-ui; }
.tm3::backdrop { background:#152d3bf2 }
.tm3 svg { display:block; width:min(100%,77dvh); background:#badfdf; border-radius:9px; margin:8px auto }
.tm3 header,.tm3 section { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin:5px 0 }
.tm3 header { justify-content:space-between }
.tm3 button { color:white; background:#21475a; font:600 15px system-ui; border:none; border-radius:8px; padding:8px 12px; min-height:44px; cursor:pointer }
.tm3 button:focus-visible { outline:3px solid #aa371f; outline-offset:2px }
.tm3 button:hover { background:#325f76 }
.tm3 [data-a=avanzar],.tm3 [data-a=bajar] { background:#086353 }
.tm3 p { margin:5px 0 }
.tm3 [role=alert] { color:#9c2c16 }
@media(max-width:500px){dialog.tm3{padding:10px;font-size:15px}.tm3 button{font-size:14px;padding:7px}.tm3 svg{max-height:22dvh}}
`

function hora(m) {
  return [Math.floor(m/60),m%60].map(n => String(n).padStart(2,'0')).join(':')
}

function narrar() {
  const voz = window.speechSynthesis?.getVoices().find(v => v.localService && /^es(-|$)/i.test(v.lang))
  if (!voz || speechSynthesis.speaking || speechSynthesis.pending) return
  const frase = new SpeechSynthesisUtterance(cuento)
  frase.voice = voz
  frase.lang = voz.lang
  speechSynthesis.speak(frase)
}

export function create(ctx, alCerrar) {
  const t = (nl,es) => ctx.t(nl,es)
  let panel
  function open(calendario = ejemplo) {
    if (panel) return panel
    const origen = document.activeElement
    let enlace = null
    const d = document.createElement('dialog')
    d.className = 'tm3'
    d.onkeydown = d.onkeyup = e => e.stopPropagation()
    d.setAttribute('aria-label','TransMilenio · 3')
    d.innerHTML = `<style>${estilo}</style><header><strong>TransMilenio · 3</strong><button type="button"></button></header>
      <div role="status" aria-atomic="true"></div><div class="vista"></div><div class="opciones"></div><div role="alert"></div>`
    const aviso = d.querySelector('[role=alert]')
    const estado = d.querySelector('[role=status]')
    const opciones = d.querySelector('.opciones')
    const cerrar = d.querySelector('button')
    cerrar.textContent = t('Sluiten','Cerrar')
    cerrar.onclick = () => d.close()
    d.onclose = () => {
      d.remove()
      panel = null
      if (origen?.isConnected) origen.focus()
      alCerrar?.(enlace)
    }
    let v
    const error = t('Opslag mislukt. Herlaad om te hervatten.','No se pudo guardar o leer el viaje. Recarga para continuar.')
    try {
      v = viaje({ get:k => sessionStorage.getItem(k), set:(k,x) => sessionStorage.setItem(k,x) }, calendario)
    } catch { aviso.textContent = error }
    panel = { estado:() => v?.estado(), transbordo:() => v ? transbordo(v.estado()) : null, close:() => d.close() }
    document.body.append(d)
    d.showModal()
    if (v) pintar()
    return panel

    function pintar(foco) {
      const s = v.estado()
      const sig = estaciones[s.estacion+1]
      const nombre = estaciones[s.estacion]
      const abierto = t('Deuren open','Puertas abiertas')
      const sitio = { pasillo:t('Gangpad','Pasillo'), ventana:t('Bij het raam','Ventana'), interior:t('Binnenstoel','Asiento interior') }[s.puesto]
      const fase = {
        cerrado:t('Geen ruimte voor een hele rit binnen de diensturen.','No cabe el viaje completo en la franja de servicio.'),
        anden:t('Perron','Andén'), abierto, abordo:`${abierto} · ${sitio}`,
        marcha:`${t('Onderweg','En marcha')} → ${sig} · ${sitio}`,
        parada:`${abierto} · ${sitio}`, fuera:transbordo(s) ? t('Overstap naar TransMiCable','Transbordo a TransMiCable') : t('Uitgestapt','Fin del viaje')
      }[s.fase]
      estado.textContent = `${t('Speltijd','Hora simulada')} ${hora(s.minuto)} · ${nombre} · ${fase}`
      if (s.aviso && s.fase !== 'fuera') estado.append(t(' · Stop gevraagd',' · Parada solicitada'))
      d.querySelector('.vista').innerHTML = escena(s)
      opciones.replaceChildren()
      const lista = acciones(s)
      function linea(texto) {
        const p = document.createElement('p')
        p.textContent = texto
        opciones.append(p)
      }
      function fila(...ids) {
        const fila = document.createElement('section')
        for (const id of ids.filter(a => lista.includes(a))) {
          const b = document.createElement('button')
          b.dataset.a = id
          b.textContent = etiquetas[id]
          b.onclick = () => {
            // Dos toques en controles sucesivos también pueden dar detail=2.
            if (!d.open || !b.isConnected) return
            try {
              if (!v.actuar(id,s.revision)) { aviso.textContent = error; return }
            } catch { aviso.textContent = error; return }
            aviso.textContent = ''
            pintar(id)
            if (id === 'recitar') narrar()
          }
          fila.append(b)
        }
        if (fila.childElementCount) opciones.append(fila)
      }
      const etiquetas = {
        esperar:t('Op bus 3 wachten','Esperar el 3'), subir:t('Instappen','Subir'), salir:t('Vertrekken','Iniciar tramo'),
        ventana:t('Aan het raam','Sentarse junto a la ventana'), interior:t('Binnenstoel','Asiento interior'), levantar:t('Opstaan','Ir al pasillo'),
        pedir:t('Stop aanvragen','Pedir parada'), avanzar:`${t('Naar','Llegar a')} ${sig}`,
        comprar:t('Kopen (-1)','Comprar (-1)'), rechazar:t('Nee, bedankt','No, gracias'), vender:t('Zelf verkopen (+1)','Vender una (+1)'),
        guardar:t('Tas sluiten','Cerrar la maleta'), seguir:t('Negeren (-1)','Ignorar (-1)'), recitar:t('Verhaal beluisteren','Escuchar al artista'),
        bajar:t('Uitstappen','Bajar'), repetir:t('Nieuwe rit','Nuevo viaje')
      }
      if (s.fase === 'anden') linea(estaciones.join(' → '))
      fila('esperar','subir','levantar','ventana','interior','pedir')
      if (s.fase === 'marcha') {
        estado.append(` · ${t('Speelfiches','Fichas ficticias')}: ${s.fichas}`)
        linea(`${s.oferta === 'vender' ? `Arepas: ${s.arepas}` :
          s.oferta === 'comprar' ? t('Arepa gekocht','Compraste una arepa') : s.oferta ? t('Aanbod afgeslagen','Rechazaste la oferta') : '¿Una arepa de maíz?'}`)
        fila('comprar','rechazar','vender')
        if (s.recital) {
          linea(t('Artiest: In mijn raam past een berg. In de bocht leen ik hem aan mijn buurman.',`Artista: «${cuento}»`))
          opciones.lastChild.setAttribute('role','status')
        }
        fila('recitar')
        linea(s.riesgo === 'guardar' ? t('Tas dicht.','Maleta cerrada.') : s.riesgo ? t('Eén fiche kwijt.','Perdiste una ficha.') :
          t('Iemand trekt aan de rits van je tas.','Alguien está abriendo la cremallera de tu maleta.'))
        fila('guardar','seguir')
      }
      if (transbordo(s)) {
        const ir = document.createElement('button')
        ir.textContent = t('Naar TransMiCable','Ir a TransMiCable')
        ir.onclick = () => {
          if (!d.open || !ir.isConnected) return
          enlace = transbordo(v.estado())
          d.close()
        }
        opciones.append(ir)
      }
      fila('bajar','salir','avanzar','repetir')
      const siguiente = { levantar:'ventana', ventana:'levantar', interior:'levantar', pedir:'comprar',
        comprar:'recitar', rechazar:'recitar', vender:'recitar', recitar:'guardar', guardar:'avanzar', seguir:'avanzar' }[foco]
      const destino = opciones.querySelector(`[data-a="${siguiente}"]`) || opciones.querySelector('button') || cerrar
      destino.focus()
    }
  }
  return { open, close:() => panel?.close() }
}
