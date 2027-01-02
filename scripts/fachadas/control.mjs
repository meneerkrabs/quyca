import { identificar } from '../../src/bogota/fachadas.js';
import { fotos, frentes } from '../../src/bogota/carrera3.js';
import { readFileSync } from 'node:fs';
const buildings = JSON.parse(readFileSync(process.argv[2]));
const { ids } = identificar({ix:-741,iz:45},{buildings});
console.log(JSON.stringify({ids:Object.fromEntries(ids), fotos, frentes}));
