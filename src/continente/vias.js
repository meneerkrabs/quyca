import { limitado, suma, MAPA } from './red.js';

export function nivelFirme(y, vehiculo) {
  return Number.isFinite(y) ? y - (vehiculo ? .13 : 0) : undefined;
}

export function seleccion(q, base) {
  const url = 'https://meneerkrabs.github.io/quyca-vias/vias/v1/';
  const firma = '550c70487dbbb5464e75097d96b8120f3bcc32cfe863e4d147d902d1e32f8b07';
  if (q.get('vias') === url) return { url, firma };
  if (q.get('vias')) return { url: q.get('vias') };
  if (!q.has('test') && base === MAPA) return { url, firma };
}

export function perfiles(url, base, firma) {
  const raiz = new URL(url.replace(/\/?$/, '/'), globalThis.location?.href);
  let indice;
  async function leer(archivo, signal, max) {
    return limitado(await fetch(new URL(archivo, raiz), { signal, credentials: 'omit' }), max);
  }
  return async (f, control) => {
    const signal = AbortSignal.any([control, AbortSignal.timeout(2100)]);
    indice ??= leer('indice.json', AbortSignal.timeout(2000), 5000000).then(async b => {
      if (firma && await suma(b)!==firma) throw Error('SHA-256 del índice de rasantes');
      const j = JSON.parse(new TextDecoder().decode(b));
      if (j.capa !== 'vias/v1' || j.mapa !== 'v2026-12-30' || j.mapa_sha256 !== base.suma ||
          !Array.isArray(j.teselas) || j.teselas.length > base.mapa.size) throw Error('Mapa incompatible');
      return new Map(j.teselas.map(t => [t.id,t]));
    });
    const t = (await indice)?.get(f.id);
    if (!t || t.fuente !== f.sha256 || t.archivo !== `t${f.id}.qv` ||
        !Number.isInteger(t.bytes) || t.bytes < 37 || t.bytes > 6000000) return;
    const b = await leer(t.archivo, signal, t.bytes);
    if (b.byteLength === t.bytes && await suma(b) === t.sha256) return b;
  };
}

// Validación atómica: ni una sola línea cambia hasta consumir todo el archivo.
export function aplicar(buffer, fuente, roads) {
  const b = new Uint8Array(buffer);
  let k=36;
  function exigir(ok) { if (!ok) throw Error('Rasante inválida'); }
  function entero() {
    let n=0;
    for (let s=0;s<=28;s+=7) {
      const a=b[k++];
      exigir(a!==undefined && (s<28 || a<=7));
      n+=(a&127)*2**s;
      if(a<128) return n;
    }
    throw Error('Entero inválido');
  }
  exigir(new DataView(buffer).getUint32(0)===0x51563100 &&
    Array.from(b.slice(4,36),a=>a.toString(16).padStart(2,'0')).join('')===fuente && entero()===roads.length);
  const cambios=roads.map(r=>{
    const flags=entero(), n=entero();
    exigir(flags===((r.bridge?5:0)|(r.tunnel?6:0)) && n<=100000 && n*2<=b.length-k);
    let s=0,h=0,i=0;
    const line=new Array(n), cotas=new Float32Array(n);
    for(let j=1;j<r.line.length;j++) {
      const [x,z]=r.line[j-1], [a,c]=r.line[j], l=Math.hypot(a-x,c-z);
      if (!l) continue;
      const m=Math.ceil(l/18);
      for(let u=i?1:0;u<=m;u++) {
        const ds=entero(), dh=entero();
        exigir(i<n && ds===Math.round(1000*(s+l*u/m))-(i?Math.round(1000*(s+l*(u-1)/m)):0));
        h+=dh%2?-(dh+1)/2:dh/2;
        exigir(h>=-500000 && h<=7000000 && (!i || dh<=ds+4));
        line[i]=[x+(a-x)*u/m,z+(c-z)*u/m];
        cotas[i++]=h/1000;
      }
      s+=l;
    }
    exigir(i===n);
    return n ? {line,cotas} : {};
  });
  exigir(k===b.length);
  roads.forEach((r,i)=>Object.assign(r,cambios[i]));
}

// El desplazamiento transversal no altera la altura de la plataforma.
export function rasante(r, tramo, fraccion, lateral) {
  const y=r.cotas[tramo];
  return y+(r.cotas[tramo+1]-y)*fraccion;
}
// Índice local en metros nacionales. Nunca elevar el suelo hasta un puente.
export function plataforma(roads, dem, conductor) {
  if (!roads.some(r => r.cotas)) return;
  // Dos pasadas: un único vector de pares (vía, segmento) para toda la tesela.
  // No conservar objetos geométricos ni listas independientes por celda.
  const celdas = new Map();
  const celda = x => Math.floor(x/32);
  // Un entero por referencia, con base suficiente para la vía más larga.
  // En una tesela excepcional conservar los índices completos, sin truncarlos.
  const baseTramo=roads.reduce((n,r)=>r.cotas?Math.max(n,r.line.length):n,1);
  const Tipo=baseTramo*roads.length<=2**32 ? Uint32Array : Float64Array;
  let total=0, pares;
  for (let paso=0;paso<2;paso++) {
    if (paso) {
      pares=new Tipo(total);
      let fin=0;
      for (const [clave,n] of celdas) {
        pares[fin]=n;
        celdas.set(clave,fin+1);
        fin+=1+n;
      }
    }
    for (let j=0;j<roads.length;j++) {
      const r=roads[j];
      if (!r.cotas) continue;
      for (let i=0;i+1<r.line.length;i++) {
        const [x,z]=r.line[i], [a,b]=r.line[i+1], m=r.width/2+14;
        if (x===a && z===b) continue;
        for (let u=celda(Math.min(x,a)-m);u<=celda(Math.max(x,a)+m);u++)
          for(let v=celda(Math.min(z,b)-m);v<=celda(Math.max(z,b)+m);v++) {
            const clave=u*100000+v, k=celdas.get(clave)??0;
            if (paso) pares[k]=j*baseTramo+i;
            else total+=k?1:2;
            celdas.set(clave,k+1);
          }
      }
    }
    if (paso) {
      let k=0;
      for (const [clave,fin] of celdas) {
        celdas.set(clave,k);
        k=fin;
      }
    }
  }
  altura.cerca=(x,z)=>celdas.has(celda(x)*100000+celda(z));
  altura.via=(x,z,nivel)=>altura(x,z,false,nivel,true);
  function altura(X,Z,terreno=false,nivel,soloVia=false) {
    const base=dem(X,Z);
    const orientar=Number.isFinite(conductor?.yaw) && Math.hypot(conductor.x-X,conductor.z-Z)<5;
    const dx=orientar?Math.sin(conductor.yaw):0, dz=orientar?Math.cos(conductor.yaw):0;
    let mejor=Infinity, y=base, via, senda=false, distancia=1.5, orilla;
    const inicio=celdas.get(celda(X)*100000+celda(Z));
    if (inicio===undefined) return soloVia ? undefined : base;
    for (let k=inicio+1;k<=inicio+pares[inicio];k++) {
      const n=pares[k], j=Math.floor(n/baseTramo), r=roads[j], i=n-j*baseTramo;
      const [x,z]=r.line[i], [a,b]=r.line[i+1], u=a-x, v=b-z, l=u*u+v*v;
      if (terreno && r.bridge) continue;
      const f=Math.max(0,Math.min(1,((X-x)*u+(Z-z)*v)/l));
      const d=Math.hypot(X-x-u*f,Z-z-v*f), margen=d-r.width/2;
      if (margen>12 || ((r.bridge||r.tunnel) && !terreno && margen>0)) continue;
      const h=rasante(r,i,f,d);
      // El sentido no importa al girar en U. La diferencia de nivel sigue dominando.
      const giro=orientar && margen<=0 ? 1.5*(1-Math.abs(u*dx+v*dz)/Math.sqrt(l)) : 0;
      const preferencia=margen<=0 ? Math.min(1,r.width*.09) : 0;
      // En un solape importa mantener la rasante, no cruzar la bisectriz
      // de los dos ejes. Comparar cotas del firme, no la altura del asiento.
      const salto = nivel === undefined ? 0 : Math.abs(h - nivel);
      const peatonal = r.width < 3 && !r.tunnel && !r.bridge;
      // Conectar el firme con el sendero durante el primer metro y medio
      // de berma, sin extender la zona transitable ni unir pisos distintos.
      if (!soloVia && !terreno && r.width >= 3 && !r.bridge && !r.tunnel && margen > 0 && margen < distancia) {
        distancia = margen;
        orilla = h;
      }
      const coste = margen > 0 ? 32 + d : d + giro - preferencia +
        (peatonal ? 5 : 0) + Math.min(18, 12 * Math.max(0, salto - .04));
      if (coste>=mejor) continue;
      mejor=coste;
      senda=peatonal;
      via=margen<=0?r:undefined;
      // La diagonal de la retícula de 1/8 de celda mide unos 5,45 m.
      const plano=terreno && r.tunnel ? 5.6 : 3;
      const paso=Math.max(0,Math.min(1,(margen-plano)/(12-plano)));
      const linea=terreno ? h-0.34 : h;
      y=paso===0 ? linea : linea+(base-linea)*paso*paso*(3-2*paso);
    }
    if (senda && orilla !== undefined && Math.abs(y-orilla) < .45) {
      const f = distancia / 1.5;
      y = orilla + (y-orilla)*f*f*(3-2*f);
    }
    return soloVia ? via : y;
  }
  return altura;
}
