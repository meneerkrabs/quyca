import { Color, ShapeUtils, Vector2 } from 'three';
import { seleccionar } from './ficha.js';
import { frentes } from './carrera3.js';

// Cruce con la Calle 11 en metros nacionales. El índice de la huella, el orden
// de los vértices y el retiro son distintos en la muestra y el mapa nacional.
const X = 865683.597,
  Z = 990075.1704;
// Huella de referencia, lado (+1 oriente), abscisas extremas desde la esquina.
const anclas = [
  [37537, 1, -99.4, -91.3],
  [37586, 1, 26.2, 44.1],
  [40500, -1, -110.7, -86.4],
  [40501, 1, -89.4, -71.9],
  [40503, 1, -71.9, -58.1],
  [40508, 1, -58.1, -49.9],
  [40509, -1, -71.9, -58.4],
  [40531, 1, -49.9, -40.5],
  [40534, -1, -58.4, -43.6],
  [40538, 1, -40.5, -21.4],
  [40548, 1, -21.4, -3.2],
  [40670, -1, -24.8, -4.9],
  [40675, 1, 4.3, 26.1],
  [40681, -1, 5, 36],
];
function arista(ring) {
  const ang = ((ring[0][1] > Z ? 32 : 34) * Math.PI) / 180;
  const lateral = ([i, j]) => (i - X) * Math.cos(ang) + (j - Z) * Math.sin(ang);
  const abscisa = ([i, j]) => (i - X) * Math.sin(ang) - (j - Z) * Math.cos(ang);
  const borde = ring.filter((p) => Math.abs(lateral(p)) < 5.8).sort((a, b) => abscisa(a) - abscisa(b));
  return { lateral, abscisa, borde };
}
export function identificar(t, v) {
  if (t.ix !== -741 || t.iz !== 45) return;
  const ids = new Map();
  for (const b of v.buildings) {
    const [[x, z]] = b.ring;
    if (Math.abs(x - X) > 85 || Math.abs(z - Z) > 115) continue;
    const { lateral, abscisa, borde } = arista(b.ring);
    if (borde.length < 2) continue;
    const lado = Math.sign(lateral(borde[0]));
    const inicio = abscisa(borde[0]),
      fin = abscisa(borde.at(-1));
    const a = anclas.find(([, s, l, r]) => lado === s && Math.abs(inicio - l) < 0.35 && Math.abs(fin - r) < 0.35);
    if (a) ids.set(b.id, a[0]);
  }
  if (ids.size !== anclas.length || new Set(ids.values()).size !== anclas.length) return;
  // Los dos vacíos participan en colisiones sin cambiar el inventario ni la
  // densidad de la tesela descargada.
  const rellenos = [];
  const a = (32 * Math.PI) / 180,
    u = Math.sin(a),
    w = Math.cos(a);
  for (const [id, inicio, fin, fondo] of [
    [54467018, -86.3, -72, 9],
    [54464097, -43.6, -24.8, 8],
  ]) {
    const ring = [
      [inicio, 3],
      [fin, 3],
      [fin, fondo],
      [inicio, fondo],
    ].map(([s, d]) => [X + s * u - d * w, Z - s * w - d * u]);
    rellenos.push({ id, ring, holes: [], n: 1, levels: 1 });
    ids.set(id, id);
  }
  return { ids, rellenos };
}

// Un lote por bloque, con normales planas y UV en metros, sin objetos por ventana.
export function construir(t, casas, ids, x, z, detalle) {
  const puntos = [],
    colores = [],
    uv = [],
    ventanas = [],
    indices = [],
    color = new Color();
  let ventana = 0, muro;
  function cara(vertices, tono) {
    const k = puntos.length / 3;
    color.setHex(tono);
    const [a, h, b] = vertices[0],
      [c, m, d] = vertices[1],
      [e, n, f] = vertices[2];
    const horizontal = Math.abs((c - a) * (f - b) - (e - a) * (d - b)) > Math.abs(m - h) + Math.abs(n - h);
    for (const [i, y, j] of vertices) {
      puntos.push(i - x, y, j - z);
      // Reservar 255 para la pintura medida, sin otro atributo ni otro lote.
      ventanas.push(ventana || (tono === muro ? 255 : 0));
      colores.push(color.r * 255, color.g * 255, color.b * 255);
      if (horizontal) uv.push((i - x) / 2, (j - z) / 2);
      else uv.push((i - x - j + z) / 3, y / 2);
    }
    for (let i = 2; i < vertices.length; i++) indices.push(k, k + i - 1, k + i);
  }
  for (const casa of casas) {
    const referencia = ids.get(casa.id);
    const general = typeof referencia === 'object';
    const ligero = general && t.ix === -741 && t.iz === 45;
    const fichas = general ? [{ ...referencia, desde: 0, hasta: 1 }] : frentes.filter(f => f.huella === referencia);
    muro = referencia.lote ? referencia.pared : undefined;
    const ring = casa.ring;
    const { lateral, borde } = general
      ? { lateral: () => referencia.lado, borde: seleccionar(ring, referencia) }
      : arista(ring);
    if (borde.length < 2) throw Error('Falta la arista de la Carrera 3');
    const [a, b] = borde[0],
      [c, d] = borde.at(-1),
      largo = Math.hypot(c - a, d - b);
    const u = (c - a) / largo,
      v = (d - b) / largo,
      lado = Math.sign(lateral(borde[0]));
    const suelo = t.height((a + c) / 2, (b + d) / 2),
      alto = Math.min(...fichas.map((f) => f.altura));
    const techo = ([i, j]) => [i, suelo + alto, j],
      base = ([i, j]) => [i, suelo - 4, j];
    for (const tri of ShapeUtils.triangulateShape(
      ring.map((p) => new Vector2(...p)),
      [],
    ))
      cara(
        tri.map((i) => techo(ring[i])),
        0x935339,
      );
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (!borde.includes(p) || !borde.includes(q)) cara([base(p), base(q), techo(q), techo(p)], fichas[0].pared);
    });
    // Eje local hacia el norte; profundidad positiva hacia la calle.
    const punto = (s, h, r) => [a + u * s + lado * v * r, suelo + h, b + v * s - lado * u * r];
    // Ondulación de pocos milímetros; mantener rectos los cantos de los vanos.
    function panete(i, j, y, h, tono) {
      if (!detalle || j - i < 0.55 || h - y < 0.42) return plano(i, j, y, h, 0, tono);
      const m = punto((i + j) / 2, (y + h) / 2, 0.009 * Math.sin(i * 13 + h * 7));
      const esquinas = [punto(i, y, 0), punto(j, y, 0), punto(j, h, 0), punto(i, h, 0)];
      esquinas.forEach((p, k) => cara([p, esquinas[(k + 1) % 4], m], tono));
    }
    function plano(i, j, y, h, r, color) {
      if (j > i && h > y) cara([punto(i, y, r), punto(j, y, r), punto(j, h, r), punto(i, h, r)], color);
    }
    function caja(i, j, y, h, r, f, color) {
      plano(i, j, y, h, f, color);
      // En el lote barrial no cerrar las cuatro caras de cada listón fino.
      // Conservar el fondo de vano, las jambas y los elementos con vuelo.
      if (ligero && f >= r && f - r <= .2 && Math.min(j-i,h-y) <= .18) return;
      for (const s of [i, j]) cara([punto(s, y, r), punto(s, h, r), punto(s, h, f), punto(s, y, f)], color);
      for (const k of [y, h]) cara([punto(i, k, r), punto(j, k, r), punto(j, k, f), punto(i, k, f)], color);
    }
    if (detalle) {
      const n = Math.ceil(largo / (ligero ? .68 : .43));
      const metal = 0x443b38;
      for (const m of [0.035, largo - 0.035]) caja(m - 0.025, m + 0.025, 3.31, 3.54, 0, 0.46, metal);
      for (let k = 0; k < 2; k++) {
        const y = 3.34 + 0.15 * k;
        const hilo = (s, h) => punto(s, y + h - 0.23 * Math.sin((Math.PI * s) / largo), 0.36 + k * 0.06);
        for (let i = 0; i < 8; i++) {
          const m = (i * largo) / 8,
            n = ((i + 1) * largo) / 8;
          cara([hilo(m, 0), hilo(n, 0), hilo(n, 0.017), hilo(m, 0.017)], metal);
        }
      }
      if (largo > 12) {
        caja(0.66, 0.73, 2.98, 3.05, 0, 0.53, metal);
        caja(0.58, 0.81, 2.67, 2.97, 0.31, 0.54, 0xe7be86);
        for (const y of [2.63, 2.97]) caja(0.54, 0.85, y, y + 0.05, 0.27, 0.58, metal);
        for (const m of [0.57, 0.79]) caja(m, m + 0.026, 2.68, 2.98, 0.54, 0.56, metal);
      }
      for (let k = 0; k < n; k++) {
        const s = (largo * k) / n,
          e = (largo * (k + 1)) / n;
        const piso = (m, r, h) => {
          const [i, , j] = punto(m, 0, r);
          return [i, t.height(i, j) + h, j];
        };
        const filas = ligero ? 2 : 4;
        for (let j = 0; j < filas; j++) {
          const i = j / filas,
            f = i + 1 / filas - .005;
          cara(
            [piso(s, i, 0.14), piso(e - 0.006, i, 0.14), piso(e - 0.006, f, 0.14), piso(s, f, 0.14)],
            [0xc4866d, 0xd89b81, 0xd69c85, 0xc18b7a, 0xce957e][(k * 3 + j * j + k * j) % 5],
          );
        }
        if (k % 11 === 3) {
          cara([piso(s, 0.54, 0.144), piso(e, 0.54, 0.144), piso(e, 0.87, 0.144), piso(s, 0.87, 0.144)], 0x594e42);
          for (let j = 0; j < 6; j++) {
            const m = s + j * 0.07;
            cara(
              [
                piso(m, 0.54, 0.148),
                piso(m + 0.027, 0.54, 0.148),
                piso(m + 0.027, 0.87, 0.148),
                piso(m, 0.87, 0.148),
              ],
              0x85796a,
            );
          }
        }
        cara([piso(s, 1, 0.14), piso(e, 1, 0.14), piso(e, 1, 0.04), piso(s, 1, 0.04)], 0x807167);
      }
    }
    // El muro retrocede alrededor del patio: las jambas y el fondo ya son
    // aristas del anillo. No cerrar la boca con el tramo ciego de la foto.
    const fraccion = ([i, j]) => ((i - a) * u + (j - b) * v) / largo;
    const tramos =
      fichas[0].patio && borde.length === 4
        ? [
            { ...fichas[0], hasta: fraccion(borde[1]), vanos: 'vp/vv' },
            { ...fichas[0], desde: fraccion(borde[2]), vanos: 'pv/vv' },
          ]
        : fichas;
    for (const ficha of tramos) {
      const { pared, zocalo, altura, remate } = ficha;
      const l = largo * ficha.desde,
        r = largo * ficha.hasta,
        niveles = ficha.vanos.split('/');
      if (altura > alto) {
        // Cerrar el cuerpo superior cuando una misma huella reúne casas de distinta altura.
        const fondo = -Math.min(
          5,
          ...ring
            .map((p) => Math.abs(lateral(p)))
            .filter((d) => d > 6)
            .map((d) => d - 5),
        );
        for (const s of [l, r])
          cara([punto(s, alto, 0), punto(s, alto, fondo), punto(s, altura, fondo), punto(s, altura, 0)], pared);
        plano(l, r, alto, altura, fondo, pared);
        cara([punto(l, altura, 0), punto(r, altura, 0), punto(r, altura, fondo), punto(l, altura, fondo)], 0x935339);
      }
      function muro(i, j, y, h) {
        const limite = ficha.zocaloAlto ? 1.04 : .8;
        plano(i, j, y, Math.min(limite, h), 0, zocalo);
        panete(i, j, Math.max(limite, y), h, pared);
        if (detalle && ficha.lote && y < limite && h >= limite)
          caja(i, j, limite-.04, limite, 0, .025, zocalo);
        if (detalle && y < 0.2 && j - i > 0.25) {
          const altura = 0.22 + 0.09 * Math.sin(i * 13),
            oscuro = new Color(zocalo).multiplyScalar(0.74).getHex();
          cara(
            [punto(i, -0.1, 0.005), punto(j, -0.1, 0.005), punto(j, altura, 0.005), punto(i, 0.24, 0.005)],
            oscuro,
          );
        }
      }
      niveles.forEach((fila, n) => {
        const paso = (r - l) / fila.length,
          piso = altura / niveles.length,
          y = n * piso,
          fin = y + piso;
        [...fila].forEach((tipo, k) => {
          // El lector detecta el balcón, pero no su eje. Estimarlo en el primer vano alto.
          if (general && ficha.balcon && n === 1 && k === fila.search(/[pv]/)) tipo = 'b';
          const medidas = ficha.medidas?.[n];
          const eje = k => l + (r - l) * medidas[k][0];
          const centro = medidas ? eje(k) : l + (k + .5) * paso;
          const i = !medidas ? l + k * paso : k ? (centro + eje(k-1)) / 2 : l;
          const j = !medidas ? i + paso : k+1 < fila.length ? (centro + eje(k+1)) / 2 : r;
          if (tipo === '-') return muro(i, j, n ? y : -4, fin);
          const madera = (tipo === 'p' && ficha.puerta) || ficha.carpinteria || ficha.madera;
          const puerta = 'pgbt'.includes(tipo),
            ancho = Math.min(1.68 * Math.min(centro-i,j-centro), medidas?.[k][1] * largo || (tipo === 'g' || tipo === 't' ? 3.5 : puerta ? 1.18 : 1.12));
          const iz = centro - ancho / 2,
            de = centro + ancho / 2;
          const [px,,pz] = punto(centro,0,0);
          const umbral = ficha.lote && !n && puerta ? Math.max(-1,Math.min(.65,t.height(px,pz)-suelo)) : 0;
          const pie = y + (puerta ? 0.12 + umbral : tipo === 'r' ? 1.5 : 1.06),
            dintel = y + Math.min(piso - 0.45, puerta ? 2.66 : 2.84);
          muro(i, iz, n ? y : -4, fin);
          muro(de, j, n ? y : -4, fin);
          muro(iz, de, n ? y : -4, pie);
          muro(iz, de, dintel, fin);
          // Una sola muestra por vano, estable al cambiar de detalle.
          if (!puerta || tipo === 't') ventana = Math.min(254, 1 + Math.floor(254 * Math.abs(Math.sin(iz*17 + pie*23 + a))**2));
          caja(
            iz,
            de,
            pie,
            dintel,
            0,
            -0.16,
            puerta && tipo !== 't' ? madera : ficha.vidrio ?? 0x26312e,
          );
          ventana = 0;
          if (!detalle) return;
          if (ficha.lote && tipo === 'p' && ancho > .4) {
            const luz = new Color(madera).multiplyScalar(1.45).getHex();
            for (const x of [iz, centro]) {
              for (let h = pie + .17; h < dintel - .56; h += .73)
                caja(x + .085, x + ancho/2 - .085, h, h+.54, -.16, -.12, luz);
            }
            caja(centro+.07, centro+.12, pie+.98, pie+1.06, -.12, .045, 0xb69753);
          }
          if (ficha.moldura && !puerta && n > 0) {
            // Antepecho corto de la planta noble, sin vuelo de balcón.
            for (let x=iz; x<de-.04; x+=.14) caja(x,x+.045,pie,pie+.38,.08,.14,0xe7d7b6);
            caja(iz-.05,de+.05,pie+.36,pie+.42,.07,.16,0xffeed7);
          }
          if (ficha.moldura) {
            const cal = 0xeee0c6;
            for (const x of [iz-.13,de+.04]) caja(x,x+.09,pie,dintel,0,.075,cal);
            caja(iz-.17,de+.17,dintel,dintel+.1,0,.13,cal);
            caja(iz-.2,de+.2,dintel+.1,dintel+.16,0,.17,cal);
            if (!puerta) caja(iz-.16,de+.16,pie-.14,pie-.06,0,.17,cal);
          }
          const moldura = ficha.pilastra;
          const marco = moldura ? 0xf9f2e6 : madera;
          if (moldura) {
            const tono = ficha.pilastra;
            caja(i, i + 0.16, 0.12, altura - 0.32, 0, 0.09, tono);
            caja(i - 0.03, i + 0.19, altura - 0.48, altura - 0.34, 0.09, 0.13, marco);
            for (let j = 0; j < 3; j++)
              caja(i, i + paso, altura - 0.38 + j * 0.08, altura - 0.3 + j * 0.08, 0, 0.12 + j * 0.04, marco);
          }
          if (tipo === 'a' || moldura) {
            const radio = ancho / 2,
              flecha = tipo === 'a' ? radio : 0.18;
            const arco = (q, borde) =>
              punto(centro + (radio + borde) * Math.cos(q), dintel - flecha + (flecha + borde) * Math.sin(q), 0.08);
            for (let j = 0; j < 10; j++) {
              const a = (j * Math.PI) / 10,
                b = ((j + 1) * Math.PI) / 10;
              cara([arco(a, 0), arco(b, 0), arco(b, 0.09), arco(a, 0.09)], marco);
              cara(
                [
                  arco(a, 0),
                  arco(b, 0),
                  punto(centro + radio * Math.cos(b), dintel + 0.09, 0.075),
                  punto(centro + radio * Math.cos(a), dintel + 0.09, 0.075),
                ],
                pared,
              );
            }
          }
          if (ficha.ventilacion && tipo === 'p') {
            for (let m = iz + 0.12; m < de; m += 0.15) plano(m, m + 0.014, pie, dintel, -0.13, 0x281a1b);
            for (let h = pie + 0.17; h < dintel; h += 0.57) caja(iz, de, h, h + 0.029, 0.035, 0.065, 0x593e33);
            plano(iz - 0.89, iz - 0.28, 0.36, 0.87, 0.02, 0x292325);
            for (let h = 0.39; h < 0.9; h += 0.15) plano(iz - 0.9, iz - 0.27, h, h + 0.02, 0.04, 0x898279);
          }
          for (const s of [iz, de, centro]) caja(s - 0.042, s + 0.042, pie, dintel, -0.16, 0.025, madera);
          for (const h of moldura || tipo === 'a' ? [pie] : [pie, dintel])
            caja(iz - 0.08, de + 0.08, h - 0.06, h + 0.06, -0.1, 0.065, madera);
          for (let h = pie + 0.48; h < dintel; h += 0.48) plano(iz, de, h, h + 0.036, -0.14, madera);
          if (tipo === 'v' || tipo === 'r')
            for (let s = iz; s < de; s += 0.15) caja(s, s + 0.024, pie - 0.12, dintel + 0.12, 0.065, 0.09, 0x493628);
          if (tipo === 'v' || tipo === 'r') {
            for (let h = pie + 0.1; h < dintel; h += 0.44)
              caja(iz - 0.1, de + 0.1, h, h + 0.022, 0.09, 0.115, 0x42322a);
            if (ficha.macetas) {
              caja(centro - 0.2, centro + 0.2, pie, pie + 0.3, -0.09, 0.065, 0x984f36);
              for (let q = 0; q < 36; q++) {
                const y = pie + 0.28 + q * 0.031,
                  m = centro + 0.09 * Math.sin(k * 7 + y * 6),
                  s = 0.15 * Math.sin(q * 2.4 + k);
                cara(
                  [
                    punto(m, y, 0.04),
                    punto(m + s * 0.5, y + 0.092, 0.03),
                    punto(m + s, y + 0.11, 0.05),
                    punto(m + s * 0.6, y + 0.02, 0.05),
                  ],
                  q % 13 === k ? 0xdf3827 : q % 2 ? 0x35612f : 0x699b49,
                );
              }
            }
          }
          if (tipo === 's') {
            for (const s of [iz, centro]) {
              caja(s + 0.05, s + ancho / 2 - 0.05, pie, dintel, -0.13, -0.07, 0xd5cfc4);
              caja(s + ancho / 4 - 0.019, s + ancho / 4 + 0.019, pie, dintel - 0.24, -0.07, -0.025, 0xfff8ee);
              for (let h = pie + 0.12; h < dintel; h += 0.6)
                caja(s, s + ancho / 2, h, h + 0.04, -0.07, -0.01, 0xfff8ee);
            }
          }
          if (tipo === 'b' || tipo === 's') {
            const vuelo = tipo === 'b' ? 0.68 : 0.16;
            for (const h of [pie, pie + 0.48]) caja(iz - 0.14, de + 0.14, h - 0.07, h, 0, vuelo, marco);
            for (let s = iz - 0.08; s <= de + 0.08; s += 0.16)
              caja(s, s + 0.05, pie, pie + 0.44, vuelo - 0.06, vuelo, marco);
          }
        });
      });
      if (detalle) {
        // Sombra de contacto junto al alero y al arranque del muro.
        const ancho = 0.29;
        const sombra = new Color(pared);
        for (let j = 0; j < 8; j++) {
          const h = altura - 0.14 - (j * ancho) / 8;
          plano(
            l,
            r,
            h - ancho / 8,
            h,
            0.012,
            sombra
              .setHex(pared)
              .multiplyScalar(0.4 + 0.08 * j)
              .getHex(),
          );
        }
        caja(r - 0.13, r - 0.055, 0.12, altura, 0, 0.095, 0x503e32);
        if (remate === 'teja')
          for (let s = l + 0.18; s < r - 0.1; s += 0.54)
            caja(s, s + 0.095, altura - 0.25, altura - 0.14, 0, 0.61, 0x493426);
      }
      if (ficha.moldura && detalle) {
        for (let n=1; n<=niveles.length; n++) {
          const h = altura*n/niveles.length - .24;
          caja(l,r,h-.08,h,0,.12,0xeadcc6);
        }
      }
      const vuelo = remate === 'teja' ? 0.65 : 0.24;
      caja(l, r, altura - 0.14, altura, 0, vuelo, remate === 'teja' ? 0x573c28 : 0xebdecb);
      if (remate === 'fronton') {
        const perfil = [l, (l + r) / 2 - 1.4, (l + r) / 2, (l + r) / 2 + 1.4, r];
        for (let j = 1; j < perfil.length; j++) {
          const a = perfil[j - 1],
            b = perfil[j],
            h = altura + (j === 3 ? 0.8 : 0.28),
            k = altura + (j === 2 ? 0.8 : 0.28);
          cara([punto(a, altura, 0), punto(b, altura, 0), punto(b, k, 0), punto(a, h, 0)], pared);
          cara([punto(a, h, 0), punto(b, k, 0), punto(b, k + 0.09, 0), punto(a, h + 0.09, 0)], 0xe8e2d9);
        }
        caja(l, r, 3.5, 3.59, 0, 0.11, 0xc6d6dd);
      }
      if (detalle && remate === 'teja') {
        for (let s = l; s < r - 0.16; s += 0.2) {
          const lados = ligero ? 3 : 5;
          for (let k = 0; k < lados; k++) {
            const teja = (j, d) =>
              punto(
                s + 0.1 + 0.1 * Math.cos((j * Math.PI) / lados),
                altura + 0.1 * Math.sin((j * Math.PI) / lados) + (0.72 - d) * 0.24,
                d,
              );
            cara(
              [teja(k, -0.4), teja(k + 1, -0.4), teja(k + 1, vuelo + 0.06), teja(k, vuelo + 0.06)],
              k < lados / 2 ? 0xb56845 : 0x924b33,
            );
          }
        }
        caja(l, r, altura - 0.09, altura + 0.02, vuelo, vuelo + 0.06, 0x443f38);
      }
    }
  }
  return {
    position: new Float32Array(puntos),
    color: new Uint8ClampedArray(colores),
    ventana: new Uint8Array(ventanas),
    panete: new Float32Array(uv),
    index: puntos.length > 196605 ? new Uint32Array(indices) : new Uint16Array(indices),
  };
}
