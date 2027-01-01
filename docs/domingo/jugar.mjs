import { closeSync, existsSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { avanzar, cargar, guardar, nueva, vista } from './motor.mjs';

const h = JSON.parse(readFileSync(new URL('escenas.json', import.meta.url), 'utf8'));
const archivo = process.argv[2];
let partida = nueva(h), dia;

function salvar() {
  if (!archivo) return;
  const tmp = `${archivo}.tmp`;
  const fd = openSync(tmp, 'wx', 0o600); // si ya existe, falla aquí y no se borra
  try {
    try { writeFileSync(fd, guardar(partida)); } finally { closeSync(fd); }
    renameSync(tmp, archivo);
  } catch (e) {
    try { unlinkSync(tmp); } catch { /* importa el primer error */ }
    throw e;
  }
}

function mostrar(retomada = false) {
  const v = vista(h, partida);
  console.log();
  for (const l of v.lineas) {
    if (retomada && l.dia !== v.dia) continue;
    if (l.dia !== dia) {
      const d = h.dias.find(x => x.id === (dia = l.dia));
      console.log(`\n== ${d?.titulo ?? 'Fin'} ==`);
      if (d) console.log(`[Ambiente: ${d.ambiente.map(s => h.sonidos[s].subtitulo).join(' · ')}]`);
    }
    if (l.s && !retomada) console.log(`[${h.sonidos[l.s].subtitulo}]`);
    console.log(l.q ? `${l.q}: ${l.t}` : l.t);
  }
  v.opciones.forEach((o, i) => console.log(`${i + 1}. ${o.t}`));
  if (!v.final) console.log('o. Omitir este día   s. Levantarse y salir');
  return v;
}

try {
  const retomada = Boolean(archivo && existsSync(archivo));
  if (retomada) {
    partida = cargar(h, readFileSync(archivo, 'utf8'));
    const { retomar } = vista(h, partida);
    if (retomar) console.log(retomar);
  }
  let v = mostrar(retomada);
  if (!v.final) for await (const linea of createInterface({ input: process.stdin })) {
    const r = linea.trim().toLowerCase();
    if (r === 's') break;
    const paso = r === 'o' ? 'omitir' : /^\d+$/.test(r) && v.opciones[r - 1]?.id;
    if (!paso) { console.log('Escriba el número de una opción, o bien o, o s.'); continue; }
    partida = avanzar(h, partida, paso);
    salvar();
    v = mostrar();
    if (v.final) break;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
