// Ajustes propios de juego, no fichas de fabricante. Masa en kg, batalla en m,
// giro máximo en radianes, empuje y freno en m/s² sin carga, cambios en m/s.
const perfiles = {
  golfkar: { masa: 430, batalla: 1.7, giro: .55, empuje: 3, freno: 6, cambios: [9] },
  'golfkar-lang': { masa: 570, batalla: 2.5, giro: .52, empuje: 2.6, freno: 6, cambios: [9] },
  scooter: { masa: 190, batalla: 1.3, giro: .48, empuje: 4, freno: 7, cambios: [22] },
  motor: { masa: 245, batalla: 1.4, giro: .46, empuje: 6, freno: 8, cambios: [10, 18, 26, 35, 44] },
  auto: { masa: 1250, batalla: 2.6, giro: .56, empuje: 4.5, freno: 8.5, cambios: [8, 15, 23, 33, 42] },
  taxi: { masa: 1150, batalla: 2.5, giro: .55, empuje: 4, freno: 8, cambios: [8, 15, 22, 30, 39] },
  suv: { masa: 1750, batalla: 2.8, giro: .53, empuje: 4.2, freno: 8, cambios: [8, 16, 24, 33, 41] },
  pickup: { masa: 1900, batalla: 3.1, giro: .51, empuje: 3.7, freno: 7.5, cambios: [7, 14, 21, 29, 38] },
  willys: { masa: 1100, batalla: 2, giro: .53, empuje: 3.6, freno: 7, cambios: [6, 13, 25] },
  bus: { masa: 8000, batalla: 5.7, giro: .58, empuje: 1.8, freno: 6.5, cambios: [5, 10, 16, 23, 30] },
};

const dt = 1 / 120;
const limitar = (x, min = 0, max = 1) => Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : 0;

export function inicio(vehiculo = 'auto') {
  if (!Object.hasOwn(perfiles, vehiculo)) throw new RangeError('Vehículo desconocido');
  return {
    vehiculo, velocidad: 0, marcha: 1, resto: 0, x: 0, z: 0, yaw: 0, deriva: 0, subviraje: 0,
    recorrido: 0, altura: 0, vertical: 0, cabeceo: 0, balanceo: 0, calor: 0, avisoFrenos: false,
  };
}

// Tiempo en segundos. Se conserva la fracción de paso entre cuadros.
export function avanzar(estado, mando, segundos) {
  if (!Number.isFinite(segundos) || segundos < 0 || segundos > 1) throw new RangeError('Intervalo fuera de [0, 1]');
  const e = { ...estado };
  const total = e.resto + segundos / dt;
  const pasos = Math.floor(total + 1e-10);
  e.resto = Math.max(0, total - pasos);
  for (let i = 0; i < pasos; i++) paso(e, perfiles[e.vehiculo], mando);
  return e;
}

const suelos = { pasto: .5, arena: .36, barro: .25, trocha: .65 };

// Carga adicional en kg (incluye pasajeros), pendiente positiva al subir (0.1 = 10 %).
// Volante positivo a la izquierda [-1, 1]; acelerador, freno, mano y lluvia en [0, 1].
function paso(e, p, m) {
  const masa = p.masa + limitar(m.carga, 0, 2 * p.masa);
  const v = e.velocidad;
  const pendiente = limitar(m.pendiente, -1, 1);
  const gravedad = 9.81 / Math.hypot(1, pendiente);
  if (e.marcha < p.cambios.length && v >= p.cambios[e.marcha - 1]) e.marcha++;
  if (e.marcha > 1 && v < .75 * p.cambios[e.marcha - 2]) e.marcha--;
  const regimen = v / p.cambios[e.marcha - 1];
  const reserva = e.marcha < p.cambios.length ? .8 : 0;
  const fuerza = limitar(5 * (1 - regimen) + reserva) / (1 + .26 * (e.marcha - 1));
  const motor = p.empuje * limitar(m.acelerador) * fuerza;
  const mano = limitar(m.mano);
  const eficacia = 1 - .45 * limitar((e.calor - .65) / .35);
  const freno = p.freno * limitar(m.freno) * eficacia + 3 * mano;
  const suelo = Object.hasOwn(suelos, m.suelo) ? suelos[m.suelo] : 1;
  const traccion = e.vehiculo === 'willys' ? Math.min(1, suelo * 1.7) : suelo;
  const limite = gravedad * traccion * (1 - .45 * limitar(m.lluvia));

  // Bicicleta con círculo de fricción. Se limita la petición lateral antes
  // de repartir el agarre para no anular los frenos al girar a fondo.
  const pedido = v * v * Math.tan(p.giro * limitar(m.volante, -1, 1)) / p.batalla;
  const lateral = limitar(pedido, -limite, limite);
  const longitudinal = (motor - freno) * p.masa / masa;
  const reparto = limite / Math.max(limite, Math.hypot(lateral, longitudinal));
  // La deriva ya acumulada reduce la fuerza útil para cambiar de trayectoria.
  const curva = lateral * reparto * (1 - .65 * Math.abs(e.deriva));
  e.subviraje = pedido ? 1 - curva / pedido : 0;
  const aceleracion = longitudinal * reparto - gravedad * pendiente - .14 - .0006 * v * v;
  // Retención automática al parar; el freno nunca engrana la reversa.
  e.velocidad = !v && !motor ? 0 : Math.max(0, v + aceleracion * dt);

  // Calor normalizado por el trabajo de frenado. El aviso precede a la
  // pérdida de eficacia y tiene histéresis para no parpadear al enfriar.
  e.calor = limitar(e.calor + dt * (freno * reparto * v / 1000 - e.calor / 80));
  e.avisoFrenos = e.calor >= (e.avisoFrenos ? .4 : .55);

  // El rumbo de la trayectoria y el de la carrocería se separan al patinar.
  const realista = m.modo === 'realista';
  const cola = (.55 * mano + .15 * e.subviraje * limitar(m.freno)) * (realista ? 1 : .35);
  const objetivo = -cola * curva / limite * limitar(v / 5);
  const rumbo = e.yaw + e.deriva;
  const giro = v ? curva / v * dt : 0;
  e.deriva += (objetivo - e.deriva) * dt * (realista ? 5 : 10);
  e.yaw = rumbo + giro - e.deriva;
  if (!e.velocidad) e.deriva = 0;
  const distancia = (v + e.velocidad) * dt / 2;
  e.x -= Math.sin(rumbo + giro / 2) * distancia;
  e.z -= Math.cos(rumbo + giro / 2) * distancia;
  e.recorrido += distancia;
  suspension(e, m, masa / p.masa, (e.velocidad - v) / dt, curva);
}

// Desplazamiento relativo en metros, no la cota absoluta del terreno.
// La irregularidad de la trocha depende de la distancia, no del reloj.
function suspension(e, m, peso, aceleracion, curva) {
  const ondulacion = m.suelo === 'trocha' ? .035 * Math.sin(e.recorrido * 2) : 0;
  const piso = (limitar(m.bache, -.18, .18) + ondulacion) * limitar(e.velocidad / 2);
  e.vertical += ((piso - e.altura) * 225 - 18 * e.vertical) / peso * dt;
  e.altura += e.vertical * dt;
  const moto = e.vehiculo === 'motor' || e.vehiculo === 'scooter';
  const inclinacion = e.vehiculo.startsWith('golfkar') ? .045 : .013;
  const balanceo = moto ? Math.atan(curva / 9.81) : -curva * inclinacion;
  e.balanceo += (balanceo - e.balanceo) * 9 * dt;
  e.cabeceo += (.012 * aceleracion - e.cabeceo) * 10 * dt;
}
