import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { avanzar, cargar, guardar, nueva, vista } from './motor.mjs';

const aqui = new URL('.', import.meta.url);
const h = JSON.parse(readFileSync(new URL('escenas.json', aqui), 'utf8'));
const jugar = pasos => pasos.reduce((p, x) => avanzar(h, p, x), nueva(h));
const ver = pasos => vista(h, jugar(pasos));
const ids = pasos => ver(pasos).opciones.map(o => o.id);
const texto = v => v.lineas.map(l => l.t).join('\n');

// Recorre todas las rutas, con y sin omitir días.
const rutas = [], visto = new Set(), estados = new Set();
(function seguir(p, palabras) {
  const v = vista(h, p);
  v.lineas.forEach(l => visto.add(l.t));
  for (const [k, x] of Object.entries(v.mundo)) estados.add(`${k}:${x}`);
  palabras += texto(v).split(/\s+/).length;
  if (v.final) return rutas.push({ pasos: p.pasos, final: v.final, palabras });
  assert.ok(v.opciones.length >= 2, p.pasos.join());
  for (const o of [...v.opciones.map(x => x.id), 'omitir']) seguir(avanzar(h, p, o), palabras);
})(nueva(h), 0);

test('todas las rutas terminan y todo el contenido se alcanza', t => {
  const todo = h.dias.flatMap(d => [d.resumen, ...[...d.entrada, ...d.cierre,
    ...d.decisiones.flatMap(x => [...x.lineas, ...x.opciones.flatMap(o => o.r)])].map(l => l.t)])
    .concat(h.finales.map(f => f.t));
  assert.deepEqual(todo.filter(x => !visto.has(x)), []);
  assert.deepEqual(new Set(rutas.map(r => r.final)), new Set(h.finales.map(f => f.id)));
  for (const [k, m] of Object.entries(h.mundo))
    for (const e of m.estados) assert.ok(estados.has(`${k}:${e.v}`), `${k}:${e.v}`);
  const completas = rutas.filter(r => !r.pasos.includes('omitir'));
  const n = completas.map(r => r.palabras);
  t.diagnostic(`rutas ${rutas.length}; sin omitir ${completas.length}, de ${Math.min(...n)} a ${Math.max(...n)} palabras`);
});

test('cada ruta encaja con un solo final', () => {
  for (const r of rutas) {
    const hecho = ver(r.pasos).decisiones;
    const aptos = h.finales.filter(f => Object.entries(f.si).every(([k, v]) => v.includes(hecho[k] ?? '-')));
    assert.deepEqual(aptos.map(f => f.id), [r.final], r.pasos.join());
  }
});

test('los tres días tienen diálogo, decisiones y ambiente propios', () => {
  assert.deepEqual(h.dias.map(d => d.id), ['martes', 'domingo', 'festivo']);
  const frases = h.dias.flatMap(d => d.entrada.map(l => l.t));
  assert.equal(new Set(frases).size, frases.length);
  assert.equal(new Set(h.dias.flatMap(d => d.decisiones.map(x => x.id))).size, 6);
  assert.equal(new Set(h.dias.map(d => d.ambiente.join())).size, 3);
});

test('la tabla del martes cambia el domingo y el festivo', () => {
  const cruje = v => v.lineas.some(l => l.s === 'crujido');
  for (const [tabla, suena] of [['apretar', false], ['marcar', false], ['dejar', true]]) {
    assert.equal(cruje(ver(['pie', tabla])), suena, tabla);
    assert.equal(cruje(ver(['pie', tabla, 'correr', 'animar', 'junto'])), suena, tabla);
  }
  assert.equal(ver(['pie', 'apretar']).mundo.tabla, 'firme');
});

test('la confidencia solo se cuenta si se escuchó, y Evelio la recuerda', () => {
  assert.ok(!ids(['omitir', 'correr']).includes('contar'));
  assert.throws(() => jugar(['omitir', 'correr', 'contar']), /no disponible/);
  assert.ok(ids(['pie', 'omitir', 'correr']).includes('contar'));
  const contado = ['pie', 'dejar', 'correr', 'contar', 'junto'];
  assert.match(texto(ver(contado)), /no a la plaza/);
  assert.ok(!ids(contado).includes('llamar'));
  assert.ok(ids(['pie', 'dejar', 'correr', 'callar', 'junto']).includes('llamar'));
});

test('omitir conserva lo decidido y no decide nada', () => {
  const v = ver(['sentarse', 'omitir']);
  assert.equal(v.dia, 'domingo');
  assert.deepEqual(v.decisiones, { puesto: 'sentarse' });
  const fin = ver(['omitir', 'omitir', 'omitir']);
  assert.equal(fin.final, 'fin-sin-prisa');
  assert.deepEqual(fin.decisiones, {});
  assert.throws(() => jugar(['omitir', 'omitir', 'omitir', 'omitir']), /ya terminó/);
});

test('el cierre y el resumen pertenecen al día que termina', () => {
  const dias = pasos => ver(pasos).lineas.map(l => [l.t, l.dia]);
  const cambio = dias(['pie', 'dejar']);
  assert.ok(cambio.some(([t, d]) => t === h.dias[0].cierre[0].t && d === 'martes'));
  assert.ok(cambio.some(([t, d]) => t === h.dias[1].entrada[0].t && d === 'domingo'));
  assert.deepEqual(dias(['omitir'])[0], [h.dias[0].resumen, 'martes']);
  assert.equal(dias(['omitir', 'omitir', 'omitir']).at(-1)[1], null);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('jugar.mjs', aqui))], { input: '2\n3\ns\n', encoding: 'utf8', timeout: 10000 });
  assert.ok(r.stdout.indexOf(h.dias[0].cierre[1].t) < r.stdout.indexOf(`== ${h.dias[1].titulo} ==`));
});

test('guardar y retomar da la misma escena en todas las rutas', () => {
  for (const { pasos } of rutas) for (let n = 0; n <= pasos.length; n++) {
    const p = { version: h.version, pasos: pasos.slice(0, n) };
    assert.deepEqual(vista(h, cargar(h, guardar(p))), vista(h, p));
  }
  const p = jugar(['sentarse']), copia = structuredClone(p);
  avanzar(h, p, 'apretar');
  assert.deepEqual(p, copia);
});

test('una partida dañada se rechaza', () => {
  for (const malo of ['', 'null', '[]', '{}', '{"version":1}', '{"version":1,"pasos":"pie"}',
    '{"version":2,"pasos":[]}', '{"version":1,"pasos":["volar"]}', '{"version":1,"pasos":[["pie"]]}',
    '{"version":1,"pasos":["omitir","correr","contar"]}'])
    assert.throws(() => cargar(h, malo), /Partida no válida/, malo);
});

test('sonidos usados, con subtítulo, sin música y con volumen acotado', () => {
  const usados = new Set(h.dias.flatMap(d => d.ambiente));
  JSON.stringify(h.dias, (k, v) => { if (k === 's') usados.add(v); return v; });
  assert.deepEqual([...usados].sort(), Object.keys(h.sonidos).sort());
  for (const [id, s] of Object.entries(h.sonidos)) {
    assert.ok(s.subtitulo && s.como, id);
    assert.ok(s.volumen > 0 && s.volumen <= .35, id);
    assert.doesNotMatch(JSON.stringify(s), /m[uú]sic|canci|melod|guitarra|tambor|radio/i, id);
  }
  for (const d of h.dias) {
    assert.ok(d.ambiente.every(a => h.sonidos[a].bucle), d.id);
    assert.ok(d.ambiente.reduce((n, a) => n + h.sonidos[a].volumen, 0) <= .5, d.id);
  }
});

test('los objetos caben, no se pisan y dejan libre la llegada al banco', () => {
  const { ancho, fondo, objetos, puntos, pasoMinimo } = h.plano;
  const dentro = (x, z) => x >= 0 && x <= ancho && z >= 0 && z <= fondo;
  for (const [i, a] of objetos.entries()) {
    assert.ok(dentro(a.x - a.ancho / 2, a.z - a.fondo / 2) && dentro(a.x + a.ancho / 2, a.z + a.fondo / 2), a.id);
    for (const b of objetos.slice(i + 1)) {
      if (a.silla && b.silla) continue; // solo se coloca una
      assert.ok(Math.abs(a.x - b.x) >= (a.ancho + b.ancho) / 2 || Math.abs(a.z - b.z) >= (a.fondo + b.fondo) / 2, `${a.id}/${b.id}`);
    }
  }
  for (const [x, z] of Object.values(puntos)) assert.ok(dentro(x, z));
  const [x, z1] = puntos.hablar, z0 = puntos.entrada[1];
  const estorba = objetos.filter(o => Math.abs(o.x - x) < (o.ancho + pasoMinimo) / 2 && o.z + o.fondo / 2 > z1 && o.z - o.fondo / 2 < z0);
  assert.deepEqual(estorba.map(o => o.id), ['silla-frente']); // se rodea por cualquiera de los lados
});

test('textos sin raya larga y programas sin red', () => {
  for (const f of readdirSync(aqui)) {
    const s = readFileSync(new URL(f, aqui), 'utf8');
    assert.ok(!/[\u2013\u2014]/.test(s), f);
    if (/^(motor|jugar)\.mjs$/.test(f)) assert.doesNotMatch(s, /fetch\(|node:(http|https|net|dns|tls)|https?:/, f);
  }
});

test('el lector guarda al salir, retoma y no pisa un archivo dañado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'domingo-')), archivo = join(dir, 'p.json');
  const correr = input => spawnSync(process.execPath, [fileURLToPath(new URL('jugar.mjs', aqui)), archivo], { input, encoding: 'utf8', timeout: 10000 });
  try {
    let r = correr('1\nx\ns\n');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(readFileSync(archivo, 'utf8')).pasos, ['sentarse']);
    const inicial = readFileSync(archivo, 'utf8');
    r = correr('1\no\no\n');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(h.dias[0].retomar));
    assert.ok(r.stdout.includes('Otro día habrá tinto'));
    writeFileSync(archivo, inicial);
    writeFileSync(`${archivo}.tmp`, 'pendiente');
    r = correr('1\ns\n');
    assert.equal(r.status, 1);
    assert.equal(readFileSync(`${archivo}.tmp`, 'utf8'), 'pendiente');
    assert.equal(readFileSync(archivo, 'utf8'), inicial);
    rmSync(`${archivo}.tmp`);
    writeFileSync(archivo, 'roto');
    r = correr('1\n');
    assert.equal(r.status, 1);
    assert.equal(readFileSync(archivo, 'utf8'), 'roto');
  } finally { rmSync(dir, { recursive: true }); }
});

const lector = fileURLToPath(new URL('jugar.mjs', aqui));
const enCarpeta = async hacer => {
  const dir = mkdtempSync(join(tmpdir(), 'domingo-'));
  try { await hacer(join(dir, 'p.json')); } finally { rmSync(dir, { recursive: true }); }
};

test('al retomar, el lector no repite sonidos puntuales ni muestra el día anterior', () => enCarpeta(archivo => {
  for (const pasos of [[], ['sentarse'], ['pie', 'dejar'], ['omitir'], ['pie', 'dejar', 'ceder'],
    ['pie', 'dejar', 'ceder', 'callar'], ['omitir', 'omitir'], ['pie', 'dejar', 'ceder', 'animar', 'junto'],
    ['pie', 'dejar', 'ceder', 'callar', 'junto', 'servir'], ['omitir', 'omitir', 'omitir']]) {
    const caso = pasos.join() || 'inicio', v = ver(pasos);
    writeFileSync(archivo, guardar(jugar(pasos)));
    const r = spawnSync(process.execPath, [lector, archivo], { input: 's\n', encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 0, r.stderr);
    const salida = r.stdout.split('\n');
    assert.deepEqual(salida.filter(x => x.startsWith('[') && !x.startsWith('[Ambiente: ')), [], caso);
    assert.deepEqual(salida.filter(x => x.startsWith('== ')), [`== ${v.titulo} ==`], caso);
    for (const l of v.lineas)
      assert.equal(salida.includes(l.q ? `${l.q}: ${l.t}` : l.t), l.dia === v.dia, `${caso}: ${l.t}`);
  }
}));

test('después de retomar, el siguiente paso sí trae sus sonidos y el cierre del día', () => enCarpeta(archivo => {
  writeFileSync(archivo, guardar(jugar(['pie'])));
  const { stdout } = spawnSync(process.execPath, [lector, archivo], { input: '3\ns\n', encoding: 'utf8', timeout: 10000 });
  const [antes, despues] = stdout.split('o. Omitir este día   s. Levantarse y salir');
  assert.ok(!antes.includes('[Suena una tuerca]'));
  for (const x of ['[Suena una tuerca]', '[Suena el termo]', h.dias[0].cierre[1].t, `== ${h.dias[1].titulo} ==`])
    assert.ok(despues.includes(x), x);
}));

test('si se cede el puesto, el banco ya no está lleno cuando Nubia se va', () => {
  const r = spawnSync(process.execPath, [lector], { input: '2\n3\n3\n3\ns\n', encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  const cierre = r.stdout.split('Nubia se despide y cruza la plaza.')[1].split(`== ${h.dias[2].titulo} ==`)[0];
  assert.doesNotMatch(cierre, /lleno/);
  assert.match(cierre, /Evelio: .*de pie.*puesto libre/);
});

test('si falla la escritura, el lector borra su .tmp y conserva la partida', () => enCarpeta(archivo => {
  const inicial = guardar(jugar(['pie']));
  writeFileSync(archivo, inicial);
  // Escribe una parte y falla, como un disco lleno.
  const falla = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const escribir = fs.writeFileSync;
    fs.writeFileSync = (f, d, o) => { escribir(f, d.slice(0, 5), o); throw new Error('disco lleno'); };
    syncBuiltinESMExports();`;
  const correr = () => spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(falla)}`, lector, archivo],
    { input: '1\n', encoding: 'utf8', timeout: 10000 });
  let r = correr();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /disco lleno/);
  assert.equal(readFileSync(archivo, 'utf8'), inicial);
  assert.ok(!existsSync(`${archivo}.tmp`));
  writeFileSync(`${archivo}.tmp`, 'ajeno');
  r = correr();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /EEXIST/);
  assert.equal(readFileSync(`${archivo}.tmp`, 'utf8'), 'ajeno');
}));

test('si falla el cambio de nombre, el lector borra su .tmp y no toca el destino', () => enCarpeta(async archivo => {
  const hijo = spawn(process.execPath, [lector, archivo], { timeout: 10000 });
  let error = '', listo = false;
  hijo.stderr.setEncoding('utf8').on('data', x => { error += x; });
  // La carpeta aparece después de abrir el lector: impide el cambio de nombre, no la escritura.
  hijo.stdout.on('data', () => {
    if (listo) return;
    listo = true;
    mkdirSync(archivo);
    hijo.stdin.end('1\n');
  });
  const codigo = await new Promise(fin => hijo.on('close', fin));
  assert.equal(codigo, 1);
  assert.match(error, /rename/);
  assert.ok(statSync(archivo).isDirectory());
  assert.ok(!existsSync(`${archivo}.tmp`));
}));
