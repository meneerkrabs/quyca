// Solo muestras locales de prueba. En el continente se usan las roads de vectores (#130).
import { readFile } from 'node:fs/promises';
import { abrirAlturas, seccion } from '../src/teselas.js';

export async function muestra(id) {
  const b = await readFile(`data/teselas/t${id}.tesela`);
  const buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const { X0, Z0, altura } = await abrirAlturas(buffer);
  const bytes = await seccion(buffer, 2);
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const n = d.getUint32(0, true), roads = [];
  let pos = 4 + 17 * n;
  function delta() {
    let v = 0;
    for (let s = 0; s <= 28; s += 7) {
      const a = d.getUint8(pos++);
      v |= (a & 127) << s;
      if (a < 128) return (v >>> 1) ^ -(v & 1);
    }
    throw Error('Delta inválido');
  }
  for (let i = 0; i < n; i++) {
    const k = 4 + i * 17, flags = d.getUint8(k + 11);
    let x = Math.round(X0 * 10), z = Math.round(Z0 * 10);
    const line = Array.from({ length: d.getUint16(k + 15, true) }, () => [(x += delta()) / 10, (z += delta()) / 10]);
    const osm = d.getBigUint64(k, true), sentido = d.getInt8(k + 10);
    const clave = ([u,v]) => `${osm}:${Math.round(u*10)}:${Math.round(v*10)}`;
    roads.push({ owner: id, id: osm, width: d.getUint8(k + 9) / 2, inicio: clave(line[0]), fin: clave(line.at(-1)),
      sentido, oneway: sentido !== 0, bridge: !!(flags & 1), tunnel: !!(flags & 2), line });
  }
  if (pos !== bytes.length) throw Error('Longitud de vías incorrecta');
  return { roads, altura };
}

export async function casos() {
  const monte = await muestra('-756_46'), ciudad = await muestra('-741_45');
  const curva = monte.roads.find(r => r.id === 1422834500n);
  return [
    ['curva', { ...curva, line: curva.line.slice(20, 28) }, monte.altura],
    ['puente', ciudad.roads.find(r => r.id === 867332526n), ciudad.altura],
    ['túnel', ciudad.roads.find(r => r.id === 1567953511n), ciudad.altura],
  ];
}
