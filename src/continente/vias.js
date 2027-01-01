import { limitado, suma } from './red.js';

export function perfiles(url, base) {
  const raiz = new URL(url.replace(/\/?$/, '/'), location.href);
  let indice;
  async function leer(archivo, signal, max) {
    return limitado(await fetch(new URL(archivo, raiz), { signal, credentials: 'omit' }), max);
  }
  return async (f, control) => {
    const signal = AbortSignal.any([control, AbortSignal.timeout(2100)]);
    indice ??= leer('indice.json', AbortSignal.timeout(2000), 5000000).then(b => {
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
    const line=[], cotas=new Float32Array(n);
    for(let j=1;j<r.line.length;j++) {
      const [x,z]=r.line[j-1], [a,c]=r.line[j], l=Math.hypot(a-x,c-z);
      if (!l) continue;
      const m=Math.ceil(l/18);
      for(let u=i?1:0;u<=m;u++) {
        const ds=entero(), dh=entero();
        exigir(i<n && ds===Math.round(1000*(s+l*u/m))-(i?Math.round(1000*(s+l*(u-1)/m)):0));
        h+=dh%2?-(dh+1)/2:dh/2;
        exigir(h>=-500000 && h<=7000000 && (!i || dh<=ds+4));
        line.push([x+(a-x)*u/m,z+(c-z)*u/m]);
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
