import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vincularEstaciones } from './coincidencia.mjs';

export const NOMBRE_INFORME = 'informe-cobertura.json';
const USO = 'Uso: node scripts/estaciones/vincular.mjs <estaciones-pri.json> <estaciones-osm.json> <informe-cobertura.json|carpeta> [--ayuda]';

export function esCli() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

function leerFuente(ruta, nombre) {
  if (!existsSync(ruta)) throw new Error(`No existe ${nombre}: ${basename(ruta)}`);
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    throw new Error(`${nombre} no es un JSON válido: ${basename(ruta)}`);
  }
}

// Compara en memoria el PRI histórico (CC BY-SA 4.0) con el extracto OSM (ODbL 1.0).
// Los candidatos se devuelven para revisión en memoria; la CLI no los escribe.
export function generarInforme(rutaPri, rutaOsm) {
  const pri = leerFuente(rutaPri, 'el archivo PRI histórico');
  const osm = leerFuente(rutaOsm, 'el extracto OSM');
  return vincularEstaciones(pri, osm);
}

export function main(argv) {
  const banderas = argv.filter(a => a.startsWith('--'));
  const args = argv.filter(a => !a.startsWith('--'));
  if (banderas.includes('--ayuda')) {
    console.log(USO);
    return 0;
  }
  if (args.length !== 3 || banderas.length) {
    console.error(USO);
    return 2;
  }
  const [rutaPri, rutaOsm, salida] = args;
  const destino = existsSync(salida) && statSync(salida).isDirectory() ? join(salida, NOMBRE_INFORME) : salida;
  if (!existsSync(dirname(destino))) throw new Error(`La carpeta de salida no existe: ${basename(dirname(destino))}`);
  const resultado = generarInforme(rutaPri, rutaOsm);
  writeFileSync(destino, JSON.stringify(resultado.informe, null, 2) + '\n');
  console.log(JSON.stringify(resultado.informe.resumen));
  return 0;
}

if (esCli()) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  }
}
