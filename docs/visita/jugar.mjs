// Uso: node docs/visita/jugar.mjs [archivo de partida]
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { avanzar, cargar, guardar, vista, volver } from './motor.mjs'

const historia = JSON.parse(readFileSync(new URL('historia.json', import.meta.url), 'utf8'))
const archivo = process.argv[2]
let pasos = []

function escribir() {
  if (!archivo) return
  writeFileSync(archivo + '.nueva', guardar(historia, pasos), { flag: 'wx', mode: 0o600 })
  renameSync(archivo + '.nueva', archivo)
}

function mostrar() {
  const v = vista(historia, pasos)
  console.log(`\n== ${v.titulo} ==\n`)
  for (const a of v.antes) console.log(`(${a})\n`)
  for (const l of v.texto) console.log(l.quien ? `${l.quien}: ${l.dice}` : l.dice)
  console.log()
  v.opciones.forEach((o, i) => console.log(`${i + 1}. ${o.texto}`))
  console.log(v.fin ? 'Fin.\n[v] volver un paso  [r] empezar de nuevo  [s] salir'
    : '[o] omitir el capítulo  [v] volver un paso  [s] salir')
}

try {
  if (archivo && existsSync(archivo)) {
    pasos = cargar(historia, readFileSync(archivo, 'utf8'))
    console.log('Partida retomada.')
  }
  console.log(`\n${historia.titulo}\n${historia.aviso}`)
  if (!archivo) console.log('Esta partida queda sin guardar. Para guardarla, indique un archivo.')
  mostrar()
  for await (const linea of createInterface({ input: process.stdin })) {
    const r = linea.trim().toLowerCase(), v = vista(historia, pasos)
    if (r === 's') break
    if (r === 'v') pasos = volver(pasos)
    else if (r === 'r' && v.fin) pasos = []
    else if (r === 'o' && !v.fin) pasos = avanzar(historia, pasos, 'omitir')
    else if (/^\d+$/.test(r) && v.opciones[r - 1]) pasos = avanzar(historia, pasos, v.opciones[r - 1].id)
    else { console.log('No entendí. Escriba un número o una de las letras.'); continue }
    escribir()
    mostrar()
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
