import * as T from 'three';
import { workshop } from '../scene.js';
import { products } from '../rules.js';
import { plano } from './plano.js';

const CARTON = '#c9915a', CARTON_OSCURO = '#a8703f', MADERA = '#9a7a52', OSCURO = '#193d45',
  CREMA = '#fff2d8', SOL = '#ffca4f', CADENA = '#b8bcc0', PISO = '#dcd2b4', ROJO = '#8a2d2d';

// Lotes con rotación: las solapas de las cajas abiertas caen hacia afuera.
// Tres mallas instanciadas (cajas, esferas y tubos) y un plano por letrero.
function lote(raiz) {
  const piezas = { caja: [], esfera: [], tubo: [] };
  const o = new T.Object3D(), m = new T.Matrix4(), fuera = new T.Matrix4(), escala = new T.Matrix4();
  function pieza(tipo, x, y, z, w, h, d, color, rx = 0, ry = 0, rz = 0, ox = 0, oy = 0, oz = 0) {
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz, 'YXZ');
    o.updateMatrix();
    m.copy(o.matrix).multiply(fuera.makeTranslation(ox, oy, oz)).multiply(escala.makeScale(w, h, d));
    piezas[tipo].push([m.clone(), color]);
  }
  function cerrar() {
    for (const [tipo, geometria] of [['caja', new T.BoxGeometry()], ['esfera', new T.SphereGeometry(.5, 10, 7)], ['tubo', new T.CylinderGeometry(.5, .5, 1, 8)]]) {
      const filas = piezas[tipo];
      if (!filas.length) { geometria.dispose(); continue; }
      const malla = new T.InstancedMesh(geometria, new T.MeshLambertMaterial(), filas.length);
      filas.forEach(([matriz, color], i) => { malla.setMatrixAt(i, matriz); malla.setColorAt(i, new T.Color(color)); });
      malla.name = 'descuento:' + tipo;
      raiz.add(malla);
    }
  }
  return { caja: (...a) => pieza('caja', ...a), esfera: (...a) => pieza('esfera', ...a), tubo: (...a) => pieza('tubo', ...a), cerrar };
}

// Producto del catálogo compartido, con las mismas formas que los estantes.
function producto(l, id, x, y, z, hoja) {
  const [, , , forma, color] = products[id];
  if (forma === 'botella') {
    l.esfera(x, y + .15, z, .17, .3, .17, color);
    l.esfera(x, y + .15, z, .18, .11, .18, CREMA);
    l.esfera(x, y + .31, z, .05, .08, .05, OSCURO);
  } else if (forma === 'bolsa') {
    l.caja(x, y + .16, z, .19, .32, .16, color);
    l.caja(x, y + .3, z, .2, .04, .18, CREMA);
  } else if (forma === 'pan') {
    l.esfera(x, y + .09, z, .19, .18, .36, color);
    for (const k of [-1, 0, 1]) l.esfera(x, y + .18, z + k * .08, .1, .02, .025, CREMA);
  } else {
    l.esfera(x, y + .09, z, .19, .18, .2, color);
    l.esfera(x + .03, y + .18, z, .08, .035, .05, hoja);
  }
}

// Caja de cartón abierta: fondo, cuatro paredes, cuatro solapas caídas hacia afuera y producto dentro.
function cajaAbierta(l, x, z, ancho, fondo, alto, y0, id, filas, columnas, hoja, giros = [.5, .65, .4, .7]) {
  l.caja(x, y0 + .02, z, ancho, .04, fondo, CARTON_OSCURO);
  l.caja(x, y0 + alto / 2, z + fondo / 2 - .0125, ancho, alto, .025, CARTON);
  l.caja(x, y0 + alto / 2, z - fondo / 2 + .0125, ancho, alto, .025, CARTON);
  l.caja(x + ancho / 2 - .0125, y0 + alto / 2, z, .025, alto, fondo - .05, CARTON);
  l.caja(x - ancho / 2 + .0125, y0 + alto / 2, z, .025, alto, fondo - .05, CARTON);
  // La bisagra es el borde superior de cada pared; la solapa se abre hacia afuera.
  l.caja(x, y0 + alto, z + fondo / 2 - .0125, ancho, .02, .35, CARTON, giros[0], 0, 0, 0, 0, .175);
  l.caja(x, y0 + alto, z - fondo / 2 + .0125, ancho, .02, .35, CARTON, giros[1], Math.PI, 0, 0, 0, .175);
  l.caja(x + ancho / 2 - .0125, y0 + alto, z, fondo, .02, .35, CARTON, giros[2], Math.PI / 2, 0, 0, 0, .175);
  l.caja(x - ancho / 2 + .0125, y0 + alto, z, fondo, .02, .35, CARTON, giros[3], -Math.PI / 2, 0, 0, 0, .175);
  const dx = ancho / (columnas + .5), dz = fondo / (filas + .5);
  for (let i = 0; i < columnas; i++) for (let j = 0; j < filas; j++)
    producto(l, id, x - ancho / 2 + dx * (i + .75), y0 + .04, z - fondo / 2 + dz * (j + .75), hoja);
}

// Palé de madera con tres tacos y cuatro tablas; la caja abierta va encima.
function pale(l, x, z, ancho, fondo) {
  l.caja(x, .012, z, ancho + .08, .024, fondo + .08, '#5a4632');
  for (const k of [-1, 0, 1]) l.caja(x, .07, z + k * fondo * .4, ancho + .08, .1, .12, MADERA);
  for (let i = 0; i < 4; i++) l.caja(x, .13, z - fondo / 2 + .1 + i * (fondo - .2) / 3, ancho + .08, .03, .1, MADERA);
}

// Caja 2: el mismo mostrador de la caja 1, con cadena y sin cajero.
function cajaCerrada(l, shop, c) {
  l.caja(c.x, .49, c.z, c.ancho, .98, .78, shop.color);
  l.caja(c.x, .99, c.z, c.ancho + .04, .09, .82, CREMA);
  l.caja(c.x, .17, c.z + .4, c.ancho, .08, .02, SOL);
  l.caja(c.x + .25, 1.14, c.z - .05, .5, .2, .4, CARTON);
  for (const lado of [-1, 1]) {
    l.tubo(c.x + lado * .6, .45, c.z + .62, .04, .9, .04, OSCURO);
    l.tubo(c.x + lado * .6, .02, c.z + .62, .24, .04, .24, OSCURO);
  }
  l.caja(c.x - .4, .84, c.z + .62, .4, .03, .03, CADENA);
  l.caja(c.x + .4, .84, c.z + .62, .4, .03, .03, CADENA);
  l.caja(c.x, .78, c.z + .62, .46, .03, .03, CADENA);
  for (const lado of [-1, 1]) l.caja(c.x + lado * .63, 3.23, c.z, .02, 1.1, .02, OSCURO);
}

// Riel de fila: tres postes con base, una barra y una placa amarilla.
function riel(l, r) {
  for (const k of [-1, 0, 1]) {
    l.tubo(r.x, .45, r.z + k, .04, .9, .04, OSCURO);
    l.tubo(r.x, .02, r.z + k, .3, .04, .3, OSCURO);
  }
  l.caja(r.x, .86, r.z, .04, .04, r.fondo, OSCURO);
  l.caja(r.x, .7, r.z, .03, .3, .5, SOL);
}

// Diablito con dos cajas cerradas, guardado detrás de la caja cerrada.
function diablito(l, x, z) {
  for (const lado of [-1, 1]) {
    l.tubo(x + lado * .2, .7, z, .03, 1.3, .03, ROJO);
    l.esfera(x + lado * .24, .12, z - .08, .1, .24, .24, OSCURO);
  }
  l.caja(x, 1.33, z, .43, .04, .04, ROJO);
  l.caja(x, .2, z + .12, .5, .35, .03, ROJO);
  l.caja(x, .52, z + .3, .55, .4, .4, CARTON);
  l.caja(x, .52, z + .3, .06, .41, .41, CREMA);
  l.caja(x, .9, z + .3, .5, .34, .38, CARTON_OSCURO);
}

// Cartón aplastado: plano en una esquina o de pie contra la pared.
function pila(l, p, alta) {
  if (alta) for (let i = 0; i < 3; i++)
    l.caja(p.x, .65, p.z, .1, 1.3, p.fondo, i % 2 ? CARTON : CARTON_OSCURO, 0, 0, -.06, i * .13 - .13, 0, 0);
  else for (let i = 0; i < 6; i++)
    l.caja(p.x + (i % 3 - 1) * .02, .12 + i * .19, p.z, p.ancho - .03, .17, p.fondo, i % 2 ? CARTON : CARTON_OSCURO);
}

// Lo que este formato añade a la sala compartida (scene.room): nada de paredes, suelo,
// puerta ni estantes, que siguen dibujándose una sola vez con el interior común.
export function superponer(shop, plan = plano(shop)) {
  if (!plan) return null;
  const raiz = new T.Group();
  raiz.name = 'descuento';
  const l = lote(raiz);
  const { sign } = workshop(raiz);
  const [cx, cz] = shop.caja;
  // Piso de la fila y letrero colgante hacia la puerta.
  l.caja(cx, .004, cz + 1.75, 1.3, .008, 2.7, PISO);
  for (const lado of [-1, 1]) l.caja(cx + lado * .6, 3.07, cz + 2.9, .02, 1.5, .02, OSCURO);
  for (const r of plan.rieles) riel(l, r);
  cajaCerrada(l, shop, plan.cerrada);
  diablito(l, plan.cerrada.x - .95, plan.cerrada.z - .4);
  // Palés con cajas abiertas y bandera de precio en un palo.
  for (const p of plan.palés) {
    pale(l, p.x, p.z, p.ancho, p.fondo);
    cajaAbierta(l, p.x, p.z, p.ancho - .05, p.fondo - .05, .45, .145, p.id, 3, 3, shop.color);
    l.caja(p.x + p.ancho / 2 - .08, .5, p.z + p.fondo / 2 + .32, .03, 1, .03, OSCURO);
  }
  // Caja por surtir detrás del estante izquierdo, con su aviso.
  const s = plan.porSurtir;
  cajaAbierta(l, s.x, s.z, s.ancho, s.fondo, .4, 0, s.id, 2, 2, shop.color, [.55, .7, .45, .75]);
  l.caja(s.x + s.ancho / 2 + .04, .5, s.z + .25, .03, 1, .03, OSCURO);
  pila(l, plan.esquina, false);
  pila(l, plan.cartón, true);
  for (const c of plan.carteles) sign(c.texto, c.x, c.y, c.z, c.ancho, c.alto, c.fondo, c.tinta, c.giro ?? 0);
  l.cerrar();
  return raiz;
}
