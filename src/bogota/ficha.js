const campos = ['pisos','altura','pared','madera','zocalo','vanos','remate','balcon','material','local'];
export function valida(f) {
  return f?.version === 1 && ['A','B','C'].includes(f.nivel) &&
    [f.huella,f.arista].every(n=>Number.isSafeInteger(n) && n>=0) && [1,-1].includes(f.lado) &&
    Number.isFinite(f.altura) && f.altura>=2.5 && f.altura<=30 &&
    Number.isInteger(f.pisos) && f.pisos>=1 && f.pisos<=6 &&
    typeof f.vanos==='string' && /^[pgvrsabt-]{1,12}(\/[pgvrsabt-]{1,12}){0,5}$/.test(f.vanos) &&
    f.vanos.split('/').length===f.pisos && ['teja','plano','fronton'].includes(f.remate) &&
    [f.pared,f.madera,f.zocalo].every(n=>Number.isInteger(n) && n>=0 && n<=0xffffff) &&
    typeof f.local==='boolean' && typeof f.balcon==='boolean' && typeof f.material==='string' &&
    campos.every(c=>['estimado','visto','registro'].includes(f.origen?.[c])) &&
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
