const campos = ['pisos','altura','pared','madera','zocalo','vanos','remate','balcon','material','local'];
export function valida(f) {
  return f?.version === 1 && ['A','B','C'].includes(f.nivel) &&
    [f.huella,f.arista].every(n=>Number.isSafeInteger(n) && n>=0) && [1,-1].includes(f.lado) &&
    Number.isFinite(f.altura) && f.altura>=2.5 && f.altura<=30 &&
    Number.isInteger(f.pisos) && f.pisos>=1 && f.pisos<=6 &&
    typeof f.vanos==='string' && /^[pgvrsabt-]{1,12}(\/[pgvrsabt-]{1,12}){0,5}$/.test(f.vanos) &&
    (!f.medidas || (Array.isArray(f.medidas) && f.medidas.length===f.pisos &&
      f.medidas.every((fila,n)=>Array.isArray(fila) && fila.length===f.vanos.split('/')[n]?.length &&
        fila.every((m,k)=>Array.isArray(m) && m.length===2 && m.every(Number.isFinite) &&
          m[0]>(fila[k-1]?.[0] ?? 0) && m[0]<1 && m[1]>=0 && m[1]<=1)))) &&
    f.vanos.split('/').length===f.pisos && ['teja','plano','fronton'].includes(f.remate) &&
    [f.pared,f.madera,f.zocalo].every(n=>Number.isInteger(n) && n>=0 && n<=0xffffff) &&
    typeof f.local==='boolean' && typeof f.balcon==='boolean' && typeof f.material==='string' &&
    campos.every(c=>['estimado','visto','registro','revisado'].includes(f.origen?.[c])) &&
    f.licencia==='CC BY-SA 4.0' && (f.nivel==='C' ? campos.every(c=>f.origen[c]==='estimado') :
      !!(f.lector && f.fuente && f.autor && f.fecha && f.foto));
}
// Muestreo de fichas completas: conserva la correlación entre pisos y vanos.
export function estilo(muestra, zona, huella, arista, lado) {
  const candidatas = muestra.filter(f=>f.nivel!=='C' && valida(f)).sort((a,b)=>a.huella-b.huella);
  if (!candidatas.length) return;
  let semilla = 2166136261;
  for (const c of `${zona}:${huella}`) semilla = Math.imul(semilla ^ c.charCodeAt(0),16777619);
  const elegida = candidatas[(semilla>>>0)%candidatas.length];
  return {
    version:1,nivel:'C',huella,arista,lado,zona,licencia:elegida.licencia,
    ...Object.fromEntries(campos.map(c=>[c,elegida[c]])),
    origen:Object.fromEntries(campos.map(c=>[c,'estimado'])),
  };
}
export function seleccionar(anillo,f) {
  if (!valida(f) || !Array.isArray(f.extremos) || f.extremos.length!==2) return;
  const [a,b]=f.extremos;
  if (![a,b].every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite))) return;
  const cerca=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<0.35;
  for (let i=0;i<anillo.length;i++) {
    const p=anillo[i], q=anillo[(i+1)%anillo.length];
    if (cerca(p,a) && cerca(q,b) && Math.hypot(p[0]-q[0],p[1]-q[1])>=3) return [p,q];
  }
}

export async function cargar(f,signal) {
  const r=await fetch(`./data/fachadas/${f.id}.json`,{signal});
  if (!r.ok) return;
  const d=await r.json();
  if (d.tesela===f.id && d.suma===f.sha256 && Array.isArray(d.fichas) && d.fichas.length<=512)
    return {
      fichas: d.fichas.filter(valida),
      estimado: f.id==='-741_45' && Array.isArray(d.estimado) && d.estimado.length<=3000
        ? d.estimado.filter(Number.isSafeInteger) : [],
    };
}
