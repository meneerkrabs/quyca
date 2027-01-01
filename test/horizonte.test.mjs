import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { posicion, salida, comparar, altura } from './horizonte/sol.mjs';
import perfil from './horizonte/perfil.json' with { type: 'json' };
import { createHash } from 'node:crypto';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { carpeta } from './horizonte/capturas.mjs';

test('SOL_CAPTURAS no admite dist ni alias de la carpeta de publicación', async t => {
  const tmp = await mkdtemp(join(tmpdir(),'prueba-sol-'));
  t.after(() => rm(tmp,{recursive:true,force:true}));
  await symlink(resolve('dist'),join(tmp,'alias'),'junction');
  for (const destino of ['dist','test/../dist/schermen',resolve('dist/solar'),join(tmp,'alias','nueva')])
    await assert.rejects(carpeta(destino),/fuera de dist/);
  assert.match(await carpeta(join(tmp,'permitida')),/permitida[/\\]solar-/);
});

test('versión del recorte y contraste independiente con PyEphem 4.2.1 sin refracción', () => {
  const bytes = readFileSync(new URL('./horizonte/perfil.json',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '123eaad95069bf50fb1188ff5704e616b3c3c1e4b0a75be6742fef049ae926ad');
  for (const [fecha, az, el] of [
    ['03-20T11:39',90.76388,8.77898], ['06-21T11:46',66.98733,12.79913],
    ['09-23T11:24',90.89848,8.78315], ['12-21T12:03',115.50055,13.76067],
  ]) {
    const s = posicion(Date.parse(`2026-${fecha}:00Z`));
    assert.ok(Math.abs(s.azimut-az) < 0.02 && Math.abs(s.elevacion-el) < 0.02);
  }
});

const plano = perfil.elevaciones.map(() => 0);
test('borde superior con una sola refracción y demora por una cresta artificial', () => {
  const a = salida(3, plano), b = salida(3, plano.map(() => 10));
  assert.ok(a.elevacion > -0.91 && a.elevacion < -0.85);
  assert.ok(b.elevacion > 9.60 && b.elevacion < 9.68);
  assert.ok(b.utc - a.utc > 40 * 60000);
  for (const [mes, dia, az] of [[3,20,90.8],[6,21,67],[9,23,90.9],[12,21,115.5]]) {
    const s = salida(mes, perfil.elevaciones);
    assert.equal(new Date(s.utc).getUTCDate(), dia);
    assert.ok(Math.abs(s.azimut - az) < 1);
    assert.ok(s.borde >= altura(s.azimut, perfil.elevaciones));
    const antes = posicion(s.utc - 1000);
    assert.ok(antes.borde < altura(antes.azimut, perfil.elevaciones));
    console.log(new Date(s.utc).toISOString(), s.azimut, s.elevacion);
  }
});
test('sin cobertura no se inventa una salida', () => {
  for (const p of [null, [], plano.with(42, null), plano.with(42, NaN), plano.map(() => 89)])
    assert.throws(() => salida(6,p));
  assert.throws(() => altura(49, plano));
  assert.throws(() => salida(13, plano));
});
test('intervalos cerrados: el contacto no descarta y dos fechas pueden coincidir', () => {
  assert.equal(comparar(91,93), true);
  assert.equal(comparar(91,93.01), false);
  assert.equal(comparar(salida(3,perfil.elevaciones).azimut, salida(9,perfil.elevaciones).azimut), true);
  assert.throws(() => comparar(null,91));
});
test('el paquete de producción no contiene el laboratorio ni su perfil', () => {
  const archivos = readdirSync('dist',{recursive:true,withFileTypes:true}).filter(x=>x.isFile());
  assert.ok(archivos.some(x=>x.name==='index.html'));
  for (const f of archivos) {
    assert.doesNotMatch(f.parentPath+'/'+f.name,/horizonte|perfil\.json/);
    const contenido = readFileSync(f.parentPath+'/'+f.name);
    // El hash del TIFF original también pertenece al índice nacional de producción.
    for (const marca of ['Laboratorio solar','Perfil incompleto','horizonte/sol.mjs',perfil.elevaciones.slice(0,5).join(','),perfil.elevaciones.slice(0,5).join(', ')])
      assert.ok(!contenido.includes(marca), f.name);
  }
});
