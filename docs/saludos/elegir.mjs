// Devuelve null si solo queda la frase que el hablante acaba de decir.
export function crearSelector(frases, azar = Math.random) {
  const ultimas = new Map()
  return ({ id, papel }, situacion) => {
    const opciones = frases.filter(f => f.situacion === situacion &&
      (f.papel === papel || f.papel === 'cualquiera') && f.id !== ultimas.get(id))
    if (!opciones.length) return null
    const frase = opciones[Math.floor(azar() * opciones.length)]
    ultimas.set(id, frase.id)
    return frase
  }
}
