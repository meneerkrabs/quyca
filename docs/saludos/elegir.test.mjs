import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { crearSelector } from './elegir.mjs'

const frases = JSON.parse(readFileSync(new URL('./frases.json', import.meta.url), 'utf8'))
const situaciones = ['puerta', 'sombra', 'tienda', 'equipaje', 'pasar']
const papeles = ['residente', 'visitante']
const normal = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Mulberry32: el mismo resultado en cada ejecución.
function semilla(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('hay 40 frases únicas, ocho por situación', () => {
  assert.equal(frases.length, 40)
  assert.equal(new Set(frases.map(f => f.id)).size, 40)
  assert.equal(new Set(frases.map(f => normal(f.texto))).size, 40)
  for (const s of situaciones) assert.equal(frases.filter(f => f.situacion === s).length, 8, s)
})

test('cada frase es corta, completa y sigue pendiente de revisión', () => {
  for (const f of frases) {
    assert.ok(['residente', 'visitante', 'cualquiera'].includes(f.papel), f.id)
    assert.ok(['tu', 'usted', 'ustedes', 'neutro'].includes(f.trato), f.id)
    assert.ok(f.cuando.length > 0, f.id)
    assert.match(f.texto, /^[¿¡A-ZÁÉÍÓÚÑ].*[.?!]$/u, f.id)
    assert.ok(f.texto.length <= 60, f.id)
    assert.ok(!/[\u2013\u2014]/u.test(f.texto + f.cuando), f.id)
    assert.equal(f.revision, 'pendiente', f.id)
  }
})

test('nadie repite una frase dos veces seguidas, también al cambiar de situación', () => {
  const azar = semilla(123)
  const elegir = crearSelector(frases, azar)
  const ultima = new Map()
  const vistas = new Set()
  for (let i = 0; i < 20000; i++) {
    const n = Math.floor(azar() * 20)
    const hablante = { id: n, papel: papeles[n % 2] }
    const situacion = situaciones[Math.floor(azar() * situaciones.length)]
    const frase = elegir(hablante, situacion)
    assert.equal(frase.situacion, situacion)
    assert.ok([hablante.papel, 'cualquiera'].includes(frase.papel))
    assert.notEqual(frase.id, ultima.get(n))
    ultima.set(n, frase.id)
    vistas.add(frase.id)
  }
  assert.equal(vistas.size, 40)
})

test('los extremos del azar tampoco repiten', () => {
  for (const valor of [0, 1 - Number.EPSILON]) for (const papel of papeles) for (const situacion of situaciones) {
    const elegir = crearSelector(frases, () => valor)
    const ids = Array.from({ length: 4 }, () => elegir({ id: 'a', papel }, situacion).id)
    for (let i = 1; i < ids.length; i++) assert.notEqual(ids[i], ids[i - 1])
  }
})

test('la memoria de un hablante no afecta a otro', () => {
  const elegir = crearSelector(frases, () => 0)
  const a = elegir({ id: 'a', papel: 'residente' }, 'puerta')
  assert.equal(elegir({ id: 'b', papel: 'residente' }, 'puerta').id, a.id)
  assert.notEqual(elegir({ id: 'a', papel: 'residente' }, 'puerta').id, a.id)
})

test('sin alternativa guarda silencio y conserva la última frase', () => {
  const elegir = crearSelector([frases[0]], () => 0)
  const a = { id: 'a', papel: 'residente' }
  assert.equal(elegir(a, 'puerta').id, frases[0].id)
  assert.equal(elegir(a, 'puerta'), null)
  assert.equal(elegir(a, 'desconocida'), null)
  assert.equal(elegir(a, 'puerta'), null)
})
