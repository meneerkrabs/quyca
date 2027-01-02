import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { adaptar, region, pintar } from './region.js';
import { Color } from 'three';
import { drape } from '../roads/geometry.js';
import { describeBuildings } from '../buildings/style.js';
import { makeBlock, streetFronts } from '../buildings/block.js';
import { inside } from '../world.js';
import { rasante } from './vias.js';
import { W, H, N } from './mundo.js';

function lote(borde) {
  const p = [],
    c = [],
    indices = [],
    color = new Color();
  function cara(pts, tinte, desgaste = false) {
    if (borde) for (let i=0; i<pts.length; i++) borde.push(desgaste ? (i<2 ? -1 : 1) : 0);
    const k = p.length / 3;
    color.setHex(tinte);
    for (const a of pts) {
      p.push(...a);
      c.push(color.r * 255, color.g * 255, color.b * 255);
    }
    for (let i = 2; i < pts.length; i++) indices.push(k, k + i - 1, k + i);
  }
  return {
    cara,
    // Compartir vértices dentro de una celda sin mezclar los colores de sus vecinas.
    reticula(punto, tinte) {
      const inicio=p.length/3;
      color.setHex(tinte);
      for(let j=0;j<=8;j++)for(let i=0;i<=8;i++) {
        p.push(...punto(i/8,j/8));
        c.push(color.r*255,color.g*255,color.b*255);
        const k=inicio+9*j+i;
        if(i&&j)indices.push(k-10,k-1,k,k-10,k,k-9);
      }
    },
    fin: () => ({
      ...(borde && { borde: new Int8Array(borde) }),
      position: new Float32Array(p),
      color: new Uint8Array(c),
      index: p.length > 196605 ? new Uint32Array(indices) : new Uint16Array(indices),
    }),
  };
}
export function terreno(t, i, j, fino, areas = [], densidad) {
  const { cara, fin, reticula } = lote(),
    x = t.X0 + i * W,
    z = t.Z0 + j * H;
  function punto(u, v) {
    const a = u * t.dx,
      b = v * t.dz;
    return [a, t.height(x + a, z + b), b];
  }
  const paso = fino || t.plataforma ? 1 : 2;
  for (let u = 0; u < 20; u += paso)
    for (let v = 0; v < 20; v += paso) {
      const a = punto(u, v),
        b = punto(u, v + paso),
        c = punto(u + paso, v + paso),
        d = punto(u + paso, v);
      const h = a[1],
        X = x + (u + paso / 2) * t.dx,
        Z = z + (v + paso / 2) * t.dz,
        dens = densidad?.(X, Z) ?? 0,
        urbano = dens >= 3;
      let color =
        h > 4810
          ? 0xf2f8fc
          : h > 4300
            ? 0x898581
            : h > 3550
              ? 0x999253
              : urbano
                ? dens >= 6
                  ? 0xaaa599
                  : 0xb49c7e
                : h < 2
                  ? 0xe0c68f
                  : 0x78954c;
      for (const area of areas)
        if (inside(X, Z, area.ring) && !area.holes?.some((r) => inside(X, Z, r))) {
          if (/residential|commercial|industrial|retail/.test(area.kind)) color = 0xaaa599;
          if (/forest|wood|park|grass/.test(area.kind)) color = 0x548445;
          if (/water/.test(area.kind)) color = 0x4e939b;
        }
      if (t.plataforma) {
        // Retícula fina solo donde hay una vía; el borde no depende del nivel.
        const cerca = (u,v) => t.plataforma.cerca(x+u*t.dx,z+v*t.dz);
        const ocupado = (u,v) => (fino || u<=0 || u>=19 || v<=0 || v>=19) &&
          (cerca(u,v)||cerca(u+1,v)||cerca(u,v+1)||cerca(u+1,v+1));
        if (ocupado(u,v)) {
          reticula((a,b)=>punto(u+a,v+b),color);
        } else {
          const borde=[];
          function lado(p,du,dv,fu,fv,vecino) {
            borde.push(p);
            if(vecino) for(let h=1;h<8;h++) borde.push(punto(u+du+fu*h/8,v+dv+fv*h/8));
          }
          lado(a,0,0,0,1,ocupado(u-1,v));
          lado(b,0,1,1,0,ocupado(u,v+1));
          lado(c,1,1,0,-1,ocupado(u+1,v));
          lado(d,1,0,-1,0,ocupado(u,v-1));
          const medio=punto(u+.5,v+.5);
          borde.forEach((p,i)=>cara([medio,p,borde[(i+1)%borde.length]],color));
        }
      } else if (!fino && (u === 0 || u === 18 || v === 0 || v === 18)) {
        const borde = [a];
        if (!u) borde.push(punto(u, v + 1));
        borde.push(b);
        if (v === 18) borde.push(punto(u + 1, v + 2));
        borde.push(c);
        if (u === 18) borde.push(punto(u + 2, v + 1));
        borde.push(d);
        if (!v) borde.push(punto(u + 1, v));
        const centro = punto(u + 1, v + 1);
        borde.forEach((a, k) => cara([centro, a, borde[(k + 1) % borde.length]], color));
      } else {
        cara([a, b, d], color);
        cara([b, c, d], color);
      }
    }
  return fin();
}
// Índice de lotes: los objetos completos se dibujan una vez, la consulta física cubre también su margen.
export function dividir(t, v, rellenos = []) {
  // Misma retícula que el DEM, compartida entre los 324 bloques de la tesela.
  const conteo = new Uint8Array(360 * 360);
  function marcar(x, z, peso) {
    const i = Math.floor((x - t.X0) / t.dx),
      j = Math.floor((z - t.Z0) / t.dz);
    for (let a = Math.max(0, i - 1); a <= Math.min(359, i + 1); a++)
      for (let b = Math.max(0, j - 1); b <= Math.min(359, j + 1); b++) {
        const k = a + 360 * b;
        conteo[k] = Math.min(255, conteo[k] + peso);
      }
  }
  const densidad = (x, z) => conteo[Math.floor((x - t.X0) / t.dx) + 360 * Math.floor((z - t.Z0) / t.dz)] ?? 0;
  for (const b of v.buildings) marcar(...b.ring[0], 1);
  // Contar ramales antes de cortar por bloque. Dos ramales son una continuación,
  // tres o más comparten asfalto: allí no hay orilla de tierra entre las vías.
  const grados = new Map(), cruces = new WeakMap();
  const clave = ([x,z]) => Math.round((x-t.X0)*10)*1000000 + Math.round((z-t.Z0)*10);
  for (const r of v.roads) {
    if (r.width < 2.5) continue;
    r.line.forEach((p,i) => {
      const k = clave(p);
      let nodo=grados.get(k);
      if(!nodo) grados.set(k,nodo={ramales:0,radio:0});
      nodo.ramales+=i && i<r.line.length-1 ? 2 : 1;
      nodo.radio=Math.max(nodo.radio,r.width/2);
    });
  }
  const bloques = Array.from({ length: N * N }, () => ({
    roads: [],
    tramos: [],
    cruces,
    densidad,
    buildings: [],
    trees: [],
    areas: [],
  }));
  const ind = (x, z) =>
    Math.max(0, Math.min(N - 1, Math.floor((x - t.X0) / W))) +
    N * Math.max(0, Math.min(N - 1, Math.floor((z - t.Z0) / H)));
  const bloque = (x, z) => bloques[ind(x, z)];
  for (const b of v.buildings) bloque(...b.ring[0]).buildings.push(b);
  for (const b of rellenos) bloque(...b.ring[0]).buildings.push(b);
  for (const a of v.trees) bloque(a.x, a.z).trees.push(a);
  for (const r of v.roads) {
    if(r.width>=2.5) for(const p of r.line) {
      const nodo=grados.get(clave(p));
      if(nodo.ramales>=3) cruces.set(p,nodo.radio);
    }
    const visitados = new Set();
    for (let k = 1; k < r.line.length; k++) {
      const a = r.line[k - 1],
        b = r.line[k];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 100));
      // La física y la calzada tienen que existir en ambos lados aunque el otro bloque siga en cola.
      const cortes = Array.from({ length: n }, (_, i) => (i + 1) / n);
      if (ind(...a) !== ind(...b))
        for (const [eje, ancla, paso] of [
          [0, t.X0, W],
          [1, t.Z0, H],
        ]) {
          for (let j = 1; j < N; j++) {
            const u = (ancla + j * paso - a[eje]) / (b[eje] - a[eje]);
            if (u > 0 && u < 1) cortes.push(u);
          }
        }
      let prev = a;
      for (const u of cortes.sort((a, b) => a - b)) {
        const fin = u===1 ? b : a.map((c, l) => c + (b[l] - c) * u);
        if (prev[0] === fin[0] && prev[1] === fin[1]) continue;
        const g = bloque((prev[0] + fin[0]) / 2, (prev[1] + fin[1]) / 2);
        if (/^(residential|living_street)$/.test(r.kind)) {
          for (let h = 0; h <= 3; h++)
            marcar(prev[0] + ((fin[0] - prev[0]) * h) / 3, prev[1] + ((fin[1] - prev[1]) * h) / 3, 3);
        }
        g.tramos.push([r, prev, fin, k-1]);
        visitados.add(g);
        prev = fin;
      }
    }
    for (const g of visitados) g.roads.push(r);
  }
  for (const a of v.areas) {
    if (!/forest|wood|park|grass|water|military|private|restricted|prison|residential|commercial|industrial|retail/.test(a.kind)) continue;
    let l = N,
      r = 0,
      u = N,
      d = 0;
    for (const p of a.ring) {
      const k = ind(...p),
        i = k % N,
        j = Math.floor(k / N);
      l = Math.min(l, i);
      r = Math.max(r, i);
      u = Math.min(u, j);
      d = Math.max(d, j);
    }
    for (let i = l; i <= r; i++) for (let j = u; j <= d; j++) bloques[i + j * N].areas.push(a);
  }
  return bloques;
}
// Las líneas peatonales independientes también atraviesan las bocacalles.
// Recortar solo la superficie dibujada; ni el grafo ni la rasante cambian.
function bocacalles(tramos) {
  const indice=new Map();
  function celdas(a,b,w,visitar) {
    const x0=Math.floor((Math.min(a[0],b[0])-w)/32), x1=Math.floor((Math.max(a[0],b[0])+w)/32);
    const z0=Math.floor((Math.min(a[1],b[1])-w)/32), z1=Math.floor((Math.max(a[1],b[1])+w)/32);
    for(let i=x0;i<=x1;i++) for(let j=z0;j<=z1;j++) visitar(i*1000000+j);
  }
  for(const tramo of tramos) {
    const [r,a,b]=tramo;
    if(r.width<3 || r.tunnel || r.bridge || r.kind==='footway') continue;
    celdas(a,b,r.width/2,k=>{
      if(!indice.has(k)) indice.set(k,[]);
      indice.get(k).push(tramo);
    });
  }
  return (r,a,b,u,v,l,tramo)=>{
    const vecinos=new Set(), cortes=[];
    celdas(a,b,r.width/2+.2,k=>{ for(const t of indice.get(k)??[]) vecinos.add(t); });
    for(const [via,p,q,i] of vecinos) {
      const largo=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(!largo) continue;
      const dx=(q[0]-p[0])/largo,dz=(q[1]-p[1])/largo;
      const x=a[0]-p[0], z=a[1]-p[1], cos=u*dx+v*dz, sen=u*dz-v*dx;
      let inicio=0,fin=l;
      function limitar(valor,pendiente,min,max) {
        if(Math.abs(pendiente)<1e-8) return valor>=min && valor<=max;
        const s=(min-valor)/pendiente,t=(max-valor)/pendiente;
        inicio=Math.max(inicio,Math.min(s,t)); fin=Math.min(fin,Math.max(s,t));
        return inicio<fin;
      }
      const w=via.width/2+Math.abs(cos)*r.width/2+.2, h=Math.abs(sen)*r.width/2+.2;
      if(!limitar(x*dx+z*dz,cos,-h,largo+h) || !limitar(x*dz-z*dx,sen,-w,w)) continue;
      if(r.cotas && via.cotas) {
        const d=(inicio+fin)/2;
        function alturaEn(c,j) {
          const [X,Z]=c.line[j],[X1,Z1]=c.line[j+1];
          const f=Math.max(0,((a[0]+u*d-X)*(X1-X)+(a[1]+v*d-Z)*(Z1-Z))/((X1-X)**2+(Z1-Z)**2));
          return rasante(c,j,Math.min(1,f),0);
        }
        if(Math.abs(alturaEn(r,tramo)-alturaEn(via,i))>2) continue;
      }
      cortes.push([inicio,fin]);
    }
    return cortes.sort((a,b)=>a[0]-b[0]);
  };
}
export function calles(t, g, x, z) {
  let recortar;
  const { cara, fin } = lote([]);
  for (const [r, a, b, tramo] of g.tramos) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz);
    if (!l) continue;
    const u = dx / l,
      v = dz / l;
    const tierra = /track|path/.test(r.kind) || /unpaved|gravel|ground|dirt/.test(r.surface);
    const cruce = g.cruces?.has(r.line[tramo]) || g.cruces?.has(r.line[tramo+1]);
    function puntoVia(p, lado, y) {
      const [ax,az]=r.line[tramo], [bx,bz]=r.line[tramo+1];
      const f=Math.hypot(p[0]-ax,p[1]-az)/Math.hypot(bx-ax,bz-az);
      // Inglete compartido también cuando un bloque corta la recta intermedia.
      let nx=v, nz=-u;
      const previo=f<1e-7, vecino=previo?r.line[tramo-1]:f>1-1e-7?r.line[tramo+2]:null;
      if (vecino) {
        const dx=previo?ax-vecino[0]:vecino[0]-bx, dz=previo?az-vecino[1]:vecino[1]-bz;
        const largo=Math.hypot(dx,dz), denom=largo+u*dx+v*dz;
        if (denom>0.2*largo) {
          nx=(v*largo+dz)/denom;
          nz=-(u*largo+dx)/denom;
        }
      }
      return [p[0]+nx*lado-x,rasante(r,tramo,f,lado)+y,p[1]+nz*lado-z];
    }
    function cinta(ancho, offset, c, y, a0=a, b0=b) {
      if (r.cotas) {
        if (y<.1) y-=r.width<3?.033:.073;
        cara([puntoVia(a0,offset-ancho,y),puntoVia(b0,offset-ancho,y),
          puntoVia(b0,offset+ancho,y),puntoVia(a0,offset+ancho,y)], c, !cruce && (c === 0x53565a || c === 0xbfb9ad));
        return;
      }
      const punto = (p, s, k) => [
        (p[0] + v * (offset + s) - k * u - t.X0) / t.dx,
        (p[1] - u * (offset + s) - k * v - t.Z0) / t.dz,
      ];
      drape(
        [punto(a0, -ancho, 0.15), punto(b0, -ancho, -0.15), punto(b0, ancho, -0.15), punto(a0, ancho, 0.15)],
        1,
        (poly) =>
          cara(
            poly.map(([i, j]) => {
              const X = t.X0 + i * t.dx,
                Z = t.Z0 + j * t.dz;
              return [X - x, Math.max(r.bridge ? 0.3 : -Infinity, t.height(X, Z)) + y, Z - z];
            }),
            c,
          ),
      );
    }
    // En pendiente, bajar la banda unos centímetros no basta: la rasante
    // transversal puede quedar por debajo. Recortar desde el vértice original,
    // no desde el corte de bloque, con margen para el solape de 15 cm.
    if (
      !tierra &&
      !r.bridge &&
      !r.tunnel &&
      r.width >= 3 &&
      /^(primary|secondary|tertiary|unclassified|residential|living_street)$/.test(r.kind) &&
      g.densidad?.((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) >= 3
    ) {
      const recorte=(p,q)=>Math.max(0,(g.cruces?.get(q)??-1)+.3-Math.hypot(p[0]-q[0],p[1]-q[1]));
      const i=recorte(a,r.line[tramo]), j=recorte(b,r.line[tramo+1]);
      if(i+j<l) cinta(r.width/2+1.55,0,0xbfb9ad,.052,
        [a[0]+u*i,a[1]+v*i],[b[0]-u*j,b[1]-v*j]);
    }
    if(r.kind==='footway' && !r.bridge && !r.tunnel) {
      recortar??=bocacalles(g.tramos);
      const punto=d=>[a[0]+u*d,a[1]+v*d];
      let desde=0;
      for(const [inicio,fin] of recortar(r,a,b,u,v,l,tramo)) {
        if(inicio>desde) cinta(r.width/2,0,0xc6b699,.033,punto(desde),punto(inicio));
        desde=Math.max(desde,fin);
      }
      if(desde<l) cinta(r.width/2,0,0xc6b699,.033,punto(desde),b);
      continue;
    }
    cinta(
      r.width / 2,
      0,
      tierra ? 0xae8d63 : r.width < 2.5 ? 0xc6b699 : 0x53565a,
      r.width < 3 ? 0.033 : 0.073,
    );
    if (r.cotas && (r.bridge || r.tunnel)) {
      for (const lado of [-1,1]) {
        const d=lado*r.width/2, h=r.bridge?1:5.8;
        cara([puntoVia(a,d,-.45),puntoVia(a,d,h),puntoVia(b,d,h),puntoVia(b,d,-.45)],0x9e9a8d);
        if (r.bridge) {
          cinta(.13,d,0xe5d6ac,1.15);
          cara([puntoVia(a,d,1),puntoVia(a,d,1.15),puntoVia(b,d,1.15),puntoVia(b,d,1)],0x554f46);
        }
      }
      if (r.bridge) {
        const d=r.width/2;
        cara([puntoVia(a,-d,-.45),puntoVia(a,d,-.45),puntoVia(b,d,-.45),puntoVia(b,-d,-.45)],0x696761);
        // La pila ocupa un volumen, no una lámina que desaparece de perfil.
        if (tramo%3===0 && a===r.line[tramo]) {
          const cota=puntoVia(a,0,0)[1], suelo=t.height(...a);
          const debajo=t.plataforma?.via(...a,suelo);
          const libre=!debajo || debajo===r;
          if (libre && suelo<cota-.5) {
            const anillo=[];
            for(let j=0;j<8;j++) {
              const ang=j*Math.PI/4, X=a[0]+.85*Math.cos(ang), Z=a[1]+.85*Math.sin(ang);
              anillo.push([[X-x,t.height(X,Z)-.3,Z-z],[X-x,cota-.2,Z-z]]);
            }
            anillo.forEach(([p,q],j)=>{
              const [s,r]=anillo[(j+1)%8];
              cara([p,q,r,s],0x878881);
            });
          }
        }
      }
      if(r.tunnel) {
        cinta(r.width/2,0,0x656361,5.8);
        if (tramo%2===0) cinta(.19,0,0xffefbf,5.72);
        for (const lado of [-1,1]) {
          const d=lado*(r.width/2-.03);
          cara([puntoVia(a,d,1),puntoVia(a,d,1.3),puntoVia(b,d,1.3),puntoVia(b,d,1)],0xf2be42);
          if (tramo===0 || tramo===r.line.length-2) {
            const p=tramo===0?a:b;
            cara([puntoVia(p,d,-.4),puntoVia(p,d,6.6),puntoVia(p,d+lado,6.6),puntoVia(p,d+lado,-.4)],0x817d75);
            cara([puntoVia(p,0,5.8),puntoVia(p,0,6.6),puntoVia(p,d,6.6),puntoVia(p,d,5.8)],0x817d75);
          }
        }
      }
    }
    if (r.width >= 5 && !tierra) {
      // La línea amarilla separa sentidos contrarios: en una vía de un solo sentido no va.
      if (r.width >= 6 && !r.oneway) cinta(0.065, 0, 0xf4c859, 0.092);
      for (const lado of [-1, 1]) cinta(0.06, lado * (r.width / 2 - 0.18), 0xe8dfc8, 0.09);
    }
  }
  return fin();
}
export function casas(t, g, x, z, detalle) {
  if (!g.buildings.length) return;
  const local = ([a, b]) => [a - x, b - z],
    height = (a, b) => t.height(x + a, z + b);
  const buildings = g.buildings.map((b) => ({ ...b, ring: b.ring.map(local) }));
  const styles = describeBuildings({ buildings, height, places: [], STEP: 30 });
  streetFronts(
    styles,
    g.roads.map((r) => ({ ...r, line: r.line.map(local) })),
    height,
    30,
  );
  const grupos = new Map();
  for (const [i, s] of styles.entries()) {
    // streetFronts ya eligió la fachada. La cimentación no incluye la cota de acceso.
    const frente = s.front ?? 0,
      a = s.outline[frente],
      b = s.outline[(frente + 1) % s.outline.length];
    s.ground = height((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    let zona = region(x + s.x, z + s.z, s.ground);
    s.conPisos = !!buildings[i].levels;
    // Sin colisión propia en el continente no se dibuja la reja.
    s.fences = undefined;
    adaptar(s, zona);
    if (buildings[i].fachada === 'C') {
      if (s.levels > 2 || s.kind === 'shed') delete g.buildings[i].fachada;
      else {
        zona = 'candelaria';
        s.colonial = true;
        s.roof = 'teja';
        s.rise = s.outline.length === 4 ? Math.min(1.5, Math.sqrt(s.area) * .11) : 0;
        s.side = s.addition = s.detail = s.notice = null;
        s.tank = s.rebar = false;
        s.opening = 'reja';
      }
    }
    if (!grupos.has(zona)) grupos.set(zona, []);
    grupos.get(zona).push(s);
  }
  const partes = Array.from(grupos, ([zona, lista]) => {
    const geo = makeBlock(lista, detalle, () => {}, height, false);
    pintar(geo.attributes, zona);
    return geo;
  });
  const geo = partes.length === 1 ? partes[0] : mergeGeometries(partes),
    a = geo.attributes,
    color = a.color.array;
  return {
    position: a.position.array,
    normal: a.normal.array,
    color,
    uv: a.uv?.array,
    surface: a.surface?.array,
    index: geo.index.array,
  };
}