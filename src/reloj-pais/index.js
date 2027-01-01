// Parámetros ficticios del juego, no son pronósticos ni datos de mercado.
export const VERSION = 2;
const regiones = [
  ['andina', 40], ['caribe', 25], ['pacifica', 70],
  ['orinoquia', 35], ['amazonia', 55], ['insular', 30]
];
const productos = [['arroz', 30], ['cafe', 80], ['platano', 15]]; // cientos de pesos

function validarReglas(semilla, version) {
  if (!Number.isInteger(semilla) || semilla < 0 || semilla > 0xffffffff) throw new RangeError('Semilla inválida');
  if (version !== 1 && version !== 2) throw new RangeError('Versión desconocida');
}

function validarFecha(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      new Date(fecha + 'T00:00:00Z').toISOString().slice(0, 10) !== fecha) {
    throw new RangeError('Fecha inválida');
  }
}

// Cada canal tiene su propia clave: consultar otro producto no mueve la secuencia.
function muestra(clave, limite) {
  let n = 2166136261;
  for (let i = 0; i < clave.length; i++) n = Math.imul(n ^ clave.charCodeAt(i), 16777619);
  return ((n ^ (n >>> 16)) >>> 0) % limite;
}

// Fecha civil colombiana AAAA-MM-DD. El orden de campos y listas forma parte de la versión.
export function estadoDia(fecha, semilla, version = VERSION) {
  validarFecha(fecha);
  validarReglas(semilla, version);
  const zonas = regiones.map(([id, lluvia]) => {
    const clave = `${version}:${semilla}:${fecha}:${id}:`;
    const cielo = muestra(clave + 'cielo', 100);
    const clima = cielo < lluvia ? 'lluvia' : cielo < lluvia + 20 ? 'nublado' : 'soleado';
    const cierres = [];
    if (muestra(clave + 'cierre', 100) < (clima === 'lluvia' ? 12 : 3)) {
      cierres.push({ tramo: `juego:${id}:${muestra(clave + 'via', 8)}`, aviso: 'Cierre ficticio del juego. No es información vial real.' });
    }
    const oferta = productos.map(([producto, base]) => {
      const unidades = 5 + muestra(clave + producto, 21);
      // La segunda versión añade un recargo por escasez.
      const recargo = version === 2 && unidades < 10 ? 3 : 0;
      const precio = 100 * (base + muestra(clave + 'precio:' + producto, 7) - 3 + recargo);
      return { producto, unidades, precio };
    });
    return { id, clima, cierres, oferta };
  });
  return { fecha, semilla, version, regiones: zonas };
}

// Solo se guarda { semilla, version, cambios }. Cada cambio registra unidades
// compradas por fecha, región y producto, nunca el saldo calculado ni el reloj.
function validarPartida({ semilla, version, cambios }) {
  validarReglas(semilla, version);
  if (!Array.isArray(cambios)) throw new RangeError('Faltan los cambios');
  for (const { fecha, region, producto, unidades } of cambios) {
    validarFecha(fecha);
    if (!regiones.some(([id]) => id === region) || !productos.some(([id]) => id === producto) ||
        !Number.isSafeInteger(unidades) || unidades <= 0) throw new RangeError('Compra inválida');
  }
}

// Las dos versiones comparten identificadores y unidades. No se recalculan compras.
export function migrar(partida) {
  validarPartida(partida);
  return { semilla: partida.semilla, version: VERSION, cambios: partida.cambios.map(c => ({ ...c })) };
}

export function estadoJugador(fecha, partida) {
  validarPartida(partida);
  const vista = estadoDia(fecha, partida.semilla, partida.version);
  for (const cambio of partida.cambios) {
    if (cambio.fecha !== fecha) continue;
    const zona = vista.regiones.find(r => r.id === cambio.region);
    const lote = zona.oferta.find(o => o.producto === cambio.producto);
    lote.unidades = Math.max(0, lote.unidades - cambio.unidades);
  }
  return vista;
}

const DIA = 86_400_000;
const DESFASE = 5 * 3_600_000;
const INICIO = Date.UTC(2000, 0, 1, 5);
const FIN = Date.UTC(2100, 0, 1, 5);

function plausible(ms) {
  return Number.isSafeInteger(ms) && ms >= INICIO && ms < FIN;
}

// Milisegundos Unix. El juego usa UTC-5 fijo, sin consultar la zona del equipo.
// La referencia es opcional y de confianza, no una marca máxima de la partida.
// Tras más de un día, confirmar la lectura antes de usarla sin referencia.
export function reloj(ms, referencia) {
  const anclado = plausible(referencia);
  const alerta = !plausible(ms) || (anclado && (ms < referencia || ms - referencia > DIA));
  const seguro = alerta ? (anclado ? referencia : INICIO) : ms;
  const local = new Date(seguro - DESFASE);
  return {
    fecha: local.toISOString().slice(0, 10), hora: local.getUTCHours(),
    minuto: local.getUTCMinutes(), segundo: local.getUTCSeconds(), alerta
  };
}
