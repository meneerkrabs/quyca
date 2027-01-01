import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buscar, punto, cercano, catalogo } from '../src/inicio/buscar.js';
const datos = JSON.parse(readFileSync('data/cabeceras.json')).filas;
const lista = catalogo(datos);
test('todas las cabeceras y sus homónimos', () => {
  assert.equal(datos.length, 1104);
  for (const [id, nombre] of datos) assert.ok(buscar(lista, nombre).some(l => l.id === id), id);
  assert.ok(new Set(buscar(lista, 'san andres').map(l => l.departamento)).size >= 3);
  assert.equal(buscar(lista, 'medelin')[0].nombre, 'Medellín');
  assert.equal(buscar(lista, 'simon bolivar')[0].id, 'simon-bolivar');
  assert.equal(buscar(lista, 'qzzzx').length, 0);
});
test('coordenadas y alternativa cercana', () => {
  assert.equal(punto('4.596, -74.073').lon, -74.073);
  assert.equal(punto('91, 200'), null);
  assert.equal(cercano(lista, punto('12.578, -81.707')).id, '88001');
});

test('fuente de sitios: omitir predios restringidos y convertir metros nacionales', async () => {
  const { sitios } = await import('../src/inicio/fuentes.js');
  const fuente = sitios(texto => [
    { nombre:texto, municipio:'Bogotá Distrito Capital - Municipio', x:7.9*110585.9, z:9*111195.1 },
    { nombre:'Patio privado', restringido:true, x:0, z:0 },
  ]);
  const filas=await fuente.buscar('Museo');
  assert.equal(filas.length,1);
  assert.equal(filas[0].id,'4.500000,-74.000000');
  assert.equal(filas[0].departamento,'Bogotá');
});

test('las partículas de los nombres van en minúscula', () => {
  for (const [, nombre, departamento] of datos)
    assert.doesNotMatch(nombre + '|' + departamento, / (De|Del) | de (La|Las|Los|El) /);
});

test('la flecha apunta al sitio según el rumbo', async () => {
  const { flecha } = await import('../src/continente/mapa.js');
  const p = { x:0, z:0, yaw:0 };
  assert.deepEqual([[0,-9],[9,0],[0,9],[-9,0]].map(([x,z])=>flecha(p,{x,z})),['↑','→','↓','←']);
  // Mirando al oeste, el norte queda a la derecha.
  assert.equal(flecha({...p,yaw:Math.PI/2},{x:-9,z:0}),'↑');
  assert.equal(flecha({...p,yaw:Math.PI/2},{x:0,z:-9}),'→');
});
