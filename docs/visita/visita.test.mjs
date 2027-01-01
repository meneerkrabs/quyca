import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { avanzar, cargar, estado, guardar, volver, vista } from './motor.mjs'

const aqui = fileURLToPath(new URL('.', import.meta.url))
const historia = JSON.parse(readFileSync(join(aqui, 'historia.json'), 'utf8'))

// Recorre todas las combinaciones, incluida la de omitir en cada punto.
function recorrer(visitar) {
  let finales = 0
  const pila = [[]]
  while (pila.length) {
    const pasos = pila.pop()
    const v = vista(historia, pasos)
    visitar(pasos, v)
    if (v.fin) { finales++; continue }
    assert.ok(pasos.length < 30, 'la historia no debe tener ciclos')
    for (const o of v.opciones) pila.push(avanzar(historia, pasos, o.id))
    pila.push(avanzar(historia, pasos, 'omitir'))
  }
  return finales
}

const rutas = {
  cercana: [['sentarse', 'preguntar', 'verdad', 'reclamar', 'copiar', 'abrazar', 'esperar', 'leer'], 'fin-juntos'],
  callada: [['aparte', 'pedir', 'callar', 'acompanar', 'inventar', 'caminar', 'contarle', 'escribir'], 'fin-margen'],
  pendiente: [['sentarse', 'pedir', 'callar', 'reclamar', 'guardar', 'caminar', 'esperar', 'dejar'], 'fin-manana'],
  omitida: [['omitir', 'omitir', 'omitir', 'omitir'], 'fin-omitido'],
  parcial: [['sentarse', 'omitir', 'verdad', 'omitir', 'copiar', 'abrazar', 'omitir'], 'fin-omitido']
}

test('todas las rutas terminan y todo el texto se puede alcanzar', t => {
  const nodos = new Set(), lineas = new Set(), opciones = new Set()
  let completas = 0
  const total = recorrer((pasos, v) => {
    nodos.add(v.nodo)
    v.texto.forEach(l => lineas.add(l))
    if (pasos.length) opciones.add(pasos.at(-1))
    if (v.fin && !pasos.includes('omitir')) completas++
  })
  assert.deepEqual([...nodos].sort(), Object.keys(historia.nodos).sort())
  for (const n of Object.values(historia.nodos)) {
    for (const l of n.texto) assert.ok(lineas.has(l), `línea inalcanzable: ${l.dice}`)
    for (const o of n.opciones ?? []) assert.ok(opciones.has(o.id))
  }
  t.diagnostic(`${total} rutas, ${completas} sin omitir, ${nodos.size} nodos`)
  assert.equal(completas, 576)
  assert.equal(total, 3724)
})

test('ninguna ruta deja un hueco en una variante', () => {
  recorrer((pasos, v) => {
    const { variables } = estado(historia, pasos)
    const grupos = {}
    for (const l of historia.nodos[v.nodo].texto) assert.ok(Object.keys(l.si ?? {}).length <= 1)
    for (const l of historia.nodos[v.nodo].texto) for (const k of Object.keys(l.si ?? {})) {
      grupos[k] ||= l.si[k].includes(variables[k] ?? null)
    }
    for (const [k, visible] of Object.entries(grupos)) assert.ok(visible, `${v.nodo}: falta ${k}=${variables[k]}`)
  })
})

for (const [nombre, [pasos, final]] of Object.entries(rutas)) {
  test(`ruta ${nombre}`, () => {
    const v = vista(historia, pasos)
    assert.equal(v.nodo, final)
    assert.equal(v.fin, true)
  })
}

test('lo contado en la visita vuelve el primer día', () => {
  const leer = pasos => vista(historia, pasos).texto.map(l => l.dice).join(' ')
  const puerta = nombre => leer(rutas[nombre][0].slice(0, 6))
  assert.match(puerta('cercana'), /Me sirvió saberlo desde antes/)
  assert.match(puerta('callada'), /no fui capaz de decírselo/)
  const noche = nombre => leer(rutas[nombre][0].slice(0, 7))
  assert.match(noche('cercana'), /La página que me copió/)
  assert.match(noche('callada'), /Me gustó más su final/)
  assert.match(noche('pendiente'), /Me debe una página/)
})

test('guardar y retomar en cada punto conserva la misma escena', () => {
  for (const [pasos] of Object.values(rutas)) for (let i = 0; i <= pasos.length; i++) {
    const parte = pasos.slice(0, i)
    const otra = cargar(historia, guardar(historia, parte))
    assert.deepEqual(otra, parte)
    assert.deepEqual(vista(historia, otra), vista(historia, parte))
  }
})

test('una partida dañada, ajena o imposible se rechaza', () => {
  const buena = JSON.parse(guardar(historia, ['sentarse']))
  for (const mala of ['', '{', 'null', '[]', '{}',
    JSON.stringify({ ...buena, historia: 'otra' }),
    JSON.stringify({ ...buena, version: 99 }),
    JSON.stringify({ ...buena, pasos: 'sentarse' }),
    JSON.stringify({ ...buena, pasos: ['leer'] }),
    JSON.stringify({ ...buena, pasos: [null] }),
    JSON.stringify({ ...buena, pasos: [...rutas.cercana[0], 'omitir'] })
  ]) assert.throws(() => cargar(historia, mala), /partida/i)
})

test('omitir conserva lo decidido, no inventa decisiones y avisa qué pasó', () => {
  const antes = ['sentarse', 'preguntar', 'verdad']
  const despues = avanzar(historia, antes, 'omitir')
  assert.deepEqual(estado(historia, despues).variables, estado(historia, antes).variables)
  assert.ok(vista(historia, despues).antes.length)
  assert.equal(estado(historia, ['omitir']).nodo, historia.capitulos[1].inicio)
  assert.equal(estado(historia, ['omitir']).variables.libro, undefined)
})

test('volver deshace un solo paso y no cambia la lista original', () => {
  const pasos = ['sentarse', 'pedir']
  assert.deepEqual(volver(pasos), ['sentarse'])
  assert.deepEqual(volver([]), [])
  assert.equal(pasos.length, 2)
})

test('los textos no llevan raya larga, cifras, direcciones ni contactos', () => {
  const crudo = readFileSync(join(aqui, 'historia.json'), 'utf8')
  const { version, ...resto } = JSON.parse(crudo)
  assert.doesNotMatch(JSON.stringify(resto), /[\u2013\u2014\d@]|https?:|www\./)
  for (const f of readdirSync(aqui)) assert.doesNotMatch(readFileSync(join(aqui, f), 'utf8'), /\u2014/, f)
})

test('el motor y el lector solo importan archivos propios y módulos locales de Node', () => {
  for (const f of ['motor.mjs', 'jugar.mjs']) {
    const codigo = readFileSync(join(aqui, f), 'utf8')
    for (const [, m] of codigo.matchAll(/from '([^']+)'/g)) {
      assert.ok(['./motor.mjs', 'node:fs', 'node:readline'].includes(m), `${f} importa ${m}`)
    }
    assert.doesNotMatch(codigo, /\bfetch\b|import\(|WebSocket/)
  }
})

test('el lector respeta un archivo temporal anterior y conserva la partida', () => {
  const dir = mkdtempSync(join(tmpdir(), 'visita-'))
  try {
    const archivo = join(dir, 'partida.json')
    const anterior = guardar(historia, ['sentarse'])
    writeFileSync(archivo, anterior)
    writeFileSync(archivo + '.nueva', 'pendiente')
    const resultado = spawnSync(process.execPath, [join(aqui, 'jugar.mjs'), archivo],
      { input: 'o\ns\n', encoding: 'utf8', timeout: 20000 })
    assert.equal(resultado.status, 1)
    assert.equal(readFileSync(archivo, 'utf8'), anterior)
    assert.equal(readFileSync(archivo + '.nueva', 'utf8'), 'pendiente')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('el lector guarda, retoma, termina y no pisa una partida dañada', () => {
  const dir = mkdtempSync(join(tmpdir(), 'visita-'))
  const jugar = (archivo, entrada) => spawnSync(process.execPath, [join(aqui, 'jugar.mjs'), ...(archivo ? [archivo] : [])],
    { input: entrada, encoding: 'utf8', timeout: 20000 })
  try {
    const archivo = join(dir, 'partida.json')
    const a = jugar(archivo, 'x\n1\n2\nv\ns\n')
    assert.equal(a.status, 0, a.stderr)
    assert.match(a.stdout, /No entendí/)
    assert.deepEqual(cargar(historia, readFileSync(archivo, 'utf8')), ['sentarse'])
    const b = jugar(archivo, 'o\no\no\no\n')
    assert.equal(b.status, 0, b.stderr)
    assert.match(b.stdout, /Partida retomada/)
    assert.match(b.stdout, /Fin\./)

    const mala = join(dir, 'mala.json')
    writeFileSync(mala, '{roto')
    const c = jugar(mala, '1\ns\n')
    assert.equal(c.status, 1)
    assert.equal(readFileSync(mala, 'utf8'), '{roto')

    const d = jugar(null, '1\n')
    assert.equal(d.status, 0, d.stderr)
    assert.match(d.stdout, /sin guardar/)
    assert.deepEqual(readdirSync(dir).sort(), ['mala.json', 'partida.json'])
    assert.ok(existsSync(archivo))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
