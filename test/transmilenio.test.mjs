import test from 'node:test'
import assert from 'node:assert/strict'
import { horario, viaje, transbordo, estaciones } from '../src/transmilenio/viaje.js'

test('franjas en Bogotá, festivo prevalece incluso el sábado', () => {
  for (const [dia, festivo, inicio, fin] of [[1,false,240,1380],[6,false,240,1380],[6,true,270,1320],[0,false,270,1320]]) {
    assert.deepEqual(horario({dia, festivo}), [inicio, fin])
    const abrir = minuto => viaje(new Map(), {dia, festivo, minuto}).estado().fase
    assert.equal(abrir(inicio-1), 'cerrado')
    assert.equal(abrir(inicio), 'anden')
    assert.equal(abrir(fin-14), 'anden')
    assert.equal(abrir(fin-13), 'cerrado')
    assert.equal(abrir(fin-1), 'cerrado') // no cabe la escena completa
    assert.equal(abrir(fin), 'cerrado')
  }
  assert.throws(() => horario({dia:7, festivo:false}))
  assert.throws(() => horario({dia:6}))
  assert.throws(() => viaje(new Map(),{dia:1,festivo:false,minuto:NaN}))
})

function hacer(v, ...acciones) {
  for (const a of acciones) assert.ok(v.actuar(a, v.estado().revision), a)
  return v.estado()
}
const abordar = ['esperar','subir','salir']
test('Parque queda entre Biblioteca y el portal y no habilita el cable', () => {
  assert.deepEqual(estaciones,['Santa Lucía','Biblioteca','Parque','Portal Tunal'])
  const v = viaje(new Map())
  const s = hacer(v,...abordar,'avanzar','salir','avanzar','bajar')
  assert.equal(estaciones[s.estacion],'Parque')
  assert.equal(transbordo(s),null)
})
test('empezar a vender tarde no duplica el cliente', () => {
  const v = viaje(new Map())
  hacer(v,...abordar,'avanzar','salir','vender')
  assert.ok(!v.actuar('vender',v.estado().revision))
})
test('puertas, asiento, aviso, bajada intermedia sin enlace', () => {
  const v = viaje(new Map())
  assert.equal(v.actuar('subir',0), false)
  hacer(v, ...abordar, 'ventana','pedir','avanzar')
  assert.equal(v.estado().minuto,605)
  assert.equal(v.estado().aviso,true)
  assert.ok(!v.actuar('bajar',v.estado().revision))
  const s = hacer(v,'levantar','bajar')
  assert.equal(s.estacion,1)
  assert.equal(transbordo(s),null)
})

test('una decisión, una pérdida por viaje y enlace solo tras bajar', () => {
  const m = new Map(), v = viaje(m)
  hacer(v,...abordar,'comprar','recitar','seguir')
  assert.equal(v.estado().fichas,1)
  const w = viaje(m)
  for (const a of ['seguir','comprar','rechazar','vender','bajar']) assert.ok(!w.actuar(a,w.estado().revision))
  assert.equal(transbordo(hacer(w,'avanzar','salir','avanzar')),null)
  assert.equal(hacer(w,'salir','avanzar').minuto,613)
  assert.equal(transbordo(w.estado()),null)
  assert.equal(transbordo(hacer(w,'bajar')).desde,'Portal Tunal')
  assert.equal(viaje(m).estado().fichas,1)
  const nuevo = hacer(w,'repetir')
  assert.equal(nuevo.fichas,3)
  assert.equal(nuevo.arepas,2)
  assert.equal(transbordo(nuevo),null)
  assert.ok(!w.actuar('esperar',0))
  assert.deepEqual(viaje(m).estado(),nuevo)
})

test('venta atómica, duplicado, vista antigua, dos clientes, protección', () => {
  const m = new Map(), v = viaje(m)
  const antes = hacer(v,...abordar)
  const w = viaje(m)
  m.set = () => { throw Error('sin espacio') }
  assert.throws(() => hacer(v,'vender'), /sin espacio/)
  assert.deepEqual(v.estado(),antes)
  delete m.set
  hacer(v,'vender')
  assert.ok(!v.actuar('vender',antes.revision))
  assert.ok(!w.actuar('comprar',antes.revision))
  const s = hacer(v,'guardar','avanzar','salir','vender')
  assert.equal(s.fichas,5)
  assert.equal(s.arepas,0)
  assert.ok(!v.actuar('vender',s.revision))
  assert.deepEqual(viaje(m).estado(),s)
  hacer(v,'avanzar','salir')
  assert.ok(!v.actuar('vender',v.estado().revision))
})

test('rechazar no cobra, datos dañados no se sustituyen', () => {
  const m = new Map(), v = viaje(m)
  assert.equal(hacer(v,...abordar,'rechazar').fichas,3)
  m.set([...m.keys()][0], '[]!')
  assert.throws(() => viaje(m))
})

test('solo se puede restablecer el diario dañado que se leyó', () => {
  const clave = 'quyca:tm:2:2:false:600'
  for (const roto of ['{','null','{"revision":1,"pasos":["bajar"]}']) {
    const m = new Map([[clave,roto],['quyca.game','partida'],['quyca:tm:2:2:false:601','otro']])
    let fallo
    assert.throws(() => viaje(m), e => { fallo = e; return typeof e.restablecer === 'function' })
    assert.equal(m.get(clave),roto)
    m.set(clave,'nuevo')
    assert.throws(() => fallo.restablecer())
    assert.equal(m.get(clave),'nuevo')
    m.set(clave,roto)
    m.set = () => { throw Error('sin espacio') }
    assert.throws(() => fallo.restablecer(),/sin espacio/)
    assert.equal(m.get(clave),roto)
    delete m.set
    fallo.restablecer()
    assert.equal(hacer(viaje(m),'esperar').fase,'abierto')
    assert.throws(() => fallo.restablecer())
    assert.equal(m.get('quyca.game'),'partida')
    assert.equal(m.get('quyca:tm:2:2:false:601'),'otro')
  }
})

test('un fallo de lectura no autoriza sustituir la partida', () => {
  let escrituras = 0
  const almacen = { get() { throw Error('lectura') }, set() { escrituras++ } }
  assert.throws(() => viaje(almacen), e => e.message === 'lectura' && !e.restablecer)
  assert.equal(escrituras,0)
})
