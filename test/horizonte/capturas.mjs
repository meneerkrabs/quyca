import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

// Comprobar el antepasado existente antes de crear siquiera un directorio.
async function destino(ruta) {
  try { return await realpath(ruta); }
  catch (error) {
    if (error.code !== 'ENOENT' || dirname(ruta) === ruta) throw error;
    return join(await destino(dirname(ruta)),basename(ruta));
  }
}

export async function carpeta(base) {
  const dist = await realpath(new URL('../../dist/',import.meta.url));
  const raiz = await destino(resolve(base || tmpdir()));
  if (raiz === dist || raiz.startsWith(dist + sep))
    throw Error('SOL_CAPTURAS debe quedar fuera de dist');
  await mkdir(raiz,{recursive:true});
  // Una carpeta nueva evita reutilizar archivos o enlaces de otra ejecución.
  return mkdtemp(join(raiz,'solar-'));
}
