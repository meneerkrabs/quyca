// La partida es la lista de decisiones. Todo lo demás se calcula a partir de ella.
export function estado(historia, pasos) {
  let nodo = historia.capitulos[0].inicio, antes = []
  const variables = {}
  for (const paso of pasos) {
    const actual = historia.nodos[nodo]
    if (actual.fin) throw Error('Partida imposible: la historia ya terminó')
    antes = []
    if (paso === 'omitir') {
      const i = historia.capitulos.findIndex(c => c.id === actual.capitulo)
      antes = [historia.capitulos[i].resumen]
      nodo = historia.capitulos[i + 1]?.inicio ?? 'fin-omitido'
      continue
    }
    const opcion = actual.opciones.find(o => o.id === paso)
    if (!opcion) throw Error('Partida imposible: esa opción no existe aquí')
    Object.assign(variables, opcion.pone)
    nodo = opcion.ir
  }
  return { nodo, variables, antes }
}

// Una línea con condición se muestra solo si coincide. null significa que no se decidió.
export function vista(historia, pasos) {
  const { nodo, variables, antes } = estado(historia, pasos)
  const n = historia.nodos[nodo]
  return {
    nodo, antes,
    titulo: historia.capitulos.find(c => c.id === n.capitulo).titulo,
    texto: n.texto.filter(l => Object.entries(l.si ?? {}).every(([k, v]) => v.includes(variables[k] ?? null))),
    opciones: n.opciones ?? [],
    fin: !!n.fin
  }
}

export function avanzar(historia, pasos, id) {
  const nuevos = [...pasos, id]
  estado(historia, nuevos)
  return nuevos
}

export const volver = pasos => pasos.slice(0, -1)

export const guardar = (historia, pasos) =>
  JSON.stringify({ historia: historia.id, version: historia.version, pasos })

export function cargar(historia, texto) {
  let p
  try { p = JSON.parse(texto) } catch { throw Error('La partida no se puede leer') }
  if (p?.historia !== historia.id || p.version !== historia.version || !Array.isArray(p.pasos)) {
    throw Error('La partida no corresponde a esta versión de la historia')
  }
  estado(historia, p.pasos)
  return p.pasos
}
