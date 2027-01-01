export const estaciones = Object.freeze(['Santa Lucía', 'Biblioteca', 'Parque', 'Portal Tunal'])
export const ejemplo = Object.freeze({ dia: 2, festivo: false, minuto: 600 })
const tiempos = [0, 1, 2, 5, 6, 9, 10, 13] // minutos ficticios desde el comienzo de la escena
const terminal = estaciones.length - 1

export function horario({ dia, festivo }) {
  if (!Number.isInteger(dia) || dia < 0 || dia > 6 || typeof festivo !== 'boolean') throw Error('Calendario incompleto')
  return dia === 0 || festivo ? [270, 1320] : [240, 1380]
}

function inicio(calendario) {
  const [desde, hasta] = horario(calendario)
  const { minuto } = calendario
  if (!Number.isInteger(minuto) || minuto < 0 || minuto >= 1440) throw Error('Hora inválida')
  const cabe = minuto >= desde && minuto + tiempos.at(-1) < hasta
  return { fase: cabe ? 'anden' : 'cerrado', estacion: 0, minuto, fichas: 3, arepas: 2,
    oferta: null, puesto: 'pasillo', aviso: false, riesgo: null, recital: false }
}

export function transbordo(s) {
  return s.fase === 'fuera' && s.estacion === terminal ? { desde: 'Portal Tunal', destino: 'TransMiCable' } : null
}

export function acciones(s) {
  const pie = s.puesto === 'pasillo'
  switch (s.fase) {
    case 'anden': return ['esperar']
    case 'abierto': return ['subir']
    case 'abordo': return ['salir']
    case 'parada':
      return [...(pie ? ['bajar'] : ['levantar']), ...(s.estacion < terminal ? ['salir'] : [])]
    case 'fuera': return ['repetir']
    case 'marcha': {
      const lista = pie ? ['ventana','interior'] : ['levantar']
      if (!s.aviso) lista.push('pedir')
      if (!s.oferta) lista.push('comprar','rechazar','vender')
      if (s.oferta === 'vender' && s.arepas && s.cliente !== s.estacion) lista.push('vender')
      if (!s.recital) lista.push('recitar')
      if (!s.riesgo) lista.push('guardar','seguir')
      return [...lista, 'avanzar']
    }
    default: return []
  }
}

function paso(s, a, minuto) {
  if (!acciones(s).includes(a)) throw Error('Acción inválida')
  switch (a) {
    case 'esperar': s.fase = 'abierto'; s.minuto = minuto + tiempos[1]; break
    case 'subir': s.fase = 'abordo'; break
    case 'salir':
      s.fase = 'marcha'
      s.aviso = false
      s.minuto = minuto + tiempos[2 + s.estacion * 2]
      break
    case 'avanzar':
      s.fase = 'parada'
      s.minuto = minuto + tiempos[3 + s.estacion * 2]
      s.estacion++
      break
    case 'bajar': s.fase = 'fuera'; break
    case 'ventana': case 'interior': s.puesto = a; break
    case 'levantar': s.puesto = 'pasillo'; break
    case 'pedir': s.aviso = true; break
    case 'recitar': s.recital = true; break
    case 'comprar': s.oferta = a; s.fichas--; break
    case 'rechazar': s.oferta = a; break
    case 'vender': s.oferta = a; s.cliente = s.estacion; s.arepas--; s.fichas++; break
    case 'guardar': s.riesgo = a; break
    case 'seguir': s.riesgo = a; s.fichas--; break
  }
}

export class DiarioDanado extends Error {
  constructor(restablecer) {
    super('Diario de viaje dañado')
    this.restablecer = restablecer
  }
}

// Un diario por pestaña. Reconstruir en vez de confiar en saldos serializados.
export function viaje(almacen, calendario = ejemplo) {
  const base = inicio(calendario)
  const clave = `quyca:tm:2:${calendario.dia}:${calendario.festivo}:${base.minuto}`
  // Un fallo de lectura no es prueba de corrupción y nunca permite borrar.
  let anterior = almacen.get(clave)
  let revision = 0, pasos = []
  let s = { ...base }
  if (anterior != null) {
    try {
      const diario = JSON.parse(anterior)
      revision = diario.revision
      pasos = diario.pasos
      if (!Array.isArray(pasos) || !Number.isSafeInteger(revision) || revision < pasos.length || pasos.includes('repetir')) throw Error('Viaje inválido')
      for (const a of pasos) paso(s, a, base.minuto)
    } catch {
      throw new DiarioDanado(() => {
        if (almacen.get(clave) !== anterior) throw Error('El viaje cambió')
        almacen.set(clave, JSON.stringify({ revision: 0, pasos: [] }))
      })
    }
  }

  function actuar(a, version) {
    if (version !== revision || !acciones(s).includes(a) || almacen.get(clave) !== anterior) return false
    const nuevo = a === 'repetir' ? { ...base } : { ...s }
    const lista = a === 'repetir' ? [] : [...pasos, a]
    if (a !== 'repetir') paso(nuevo, a, base.minuto)
    const texto = JSON.stringify({ revision: revision + 1, pasos: lista })
    almacen.set(clave, texto)
    anterior = texto
    pasos = lista
    revision++
    s = nuevo
    return true
  }
  return { estado: () => ({ ...s, revision }), actuar }
}
