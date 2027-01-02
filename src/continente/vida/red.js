// Los bloques contiguos traen copias de la misma línea, incluso la parte
// exterior. Conservar la identidad de cada arco hasta retirar la última copia.
const transitables = new Set('trunk primary secondary tertiary residential unclassified living_street service track'.split(' '));
export const distancia2 = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2;
export const permitido = (p,q,listo,inicio) => (inicio || distancia2(p,q)>=81**2) && listo(q.x,q.z);
export function altura(e,s) {
  return e.y0 + (e.y1-e.y0)*Math.max(0,Math.min(1,s/e.length));
}
export function redLocal() {
  const nodos = new Map(), tramos = new Map(), vias = new Set(), activos = new Map(), bajas = [];
  function nodo(r,i) {
    const [x,z] = r.line[i];
    // Una boca puede enlazar con la superficie. En el interior distinguir
    // la obra por su cota, o por la bandera si falta la capa de rasantes.
    const nivel = r.cotas ? Math.round(r.cotas[i]/2) : i && i<r.line.length-1 ? +!!r.bridge - +!!r.tunnel : 0;
    const k = `${Math.round(x*100)}:${Math.round(z*100)}:${nivel}`;
    if (!nodos.has(k)) nodos.set(k,{k,x,z,degree:0,out:[]});
    return nodos.get(k);
  }
  const firmas = new WeakMap();
  function firma(r) {
    // La tesela dueña cambia incluso para copias idénticas de QTS1.
    if (!firmas.has(r)) firmas.set(r,JSON.stringify([
      r.kind,r.width,r.sentido,r.oneway,r.bridge,r.tunnel,r.line,r.cotas,
    ]));
    return firmas.get(r);
  }
  function adoptar(t) {
    const r=t.arcos[0].road;
    for (const b of activos.values()) {
      if (!b.iter) continue;
      if (!b.porId) {
        b.porId=new Map();
        for (const candidato of b.datos.roads) {
          const grupo=b.porId.get(candidato.id);
          if (grupo) grupo.push(candidato);
          else b.porId.set(candidato.id,[candidato]);
        }
      }
      if (!b.porId.get(r.id)?.some(candidato=>firma(candidato)===firma(r))) continue;
      // El bloque ya cargado toma la copia antes de que su iterador llegue al tramo.
      b.adoptados.add(t); b.lista.push(t); t.n++;
      return true;
    }
    return false;
  }
  function* abrir(bloque) {
    for (const r of bloque.datos.roads) {
      if (!transitables.has(r.kind)) { yield; continue; }
      for (let i=1;i<r.line.length;i++) {
        let a=nodo(r,i-1), b=nodo(r,i);
        if (a===b) { if (!a.degree) nodos.delete(a.k); yield; continue; }
        const k=`${r.id}/${a.k}/${b.k}`;
        let t=tramos.get(k);
        if (t && bloque.adoptados.delete(t)) { yield; continue; }
        if (t && !t.n && firma(t.arcos[0].road)!==firma(r)) {
          eliminar(t);
          a=nodo(r,i-1); b=nodo(r,i);
          t=null;
        }
        if (!t) {
          t={k,a,b,n:0,arcos:[]};
          tramos.set(k,t);
          a.degree++; b.degree++;
          const sentido = r.sentido ?? (r.oneway===-1 ? -1 : r.oneway && r.oneway!=='no' ? 1 : 0);
          const arco = (u,v,j,h) => {
            const length=Math.sqrt(distancia2(u,v));
            const e={a:u,b:v,road:r,length,dx:(v.x-u.x)/length,dz:(v.z-u.z)/length,
              offset:sentido?0:r.width/4, y0:r.cotas?.[j], y1:r.cotas?.[h],ring:r.width>=5.5};
            vias.add(e); u.out.push(e); t.arcos.push(e);
          };
          if (sentido!==-1) arco(a,b,i-1,i);
          if (sentido<=0) arco(b,a,i,i-1);
        }
        t.n++;
        yield t;
      }
    }
  }
  function eliminar(t) {
    tramos.delete(t.k);
    for (const e of t.arcos) {
      vias.delete(e);
      e.a.out.splice(e.a.out.indexOf(e),1);
    }
    for (const n of [t.a,t.b]) if (!--n.degree) nodos.delete(n.k);
  }
  function actualizar(bloques,presupuesto=256) {
    for (const [k,b] of activos) if (bloques.get(k)?.datos!==b.datos) {
      activos.delete(k);
      if (b.lista.length) bajas.push(b.lista);
    }
    for (const [k,{datos}] of bloques) if (datos && !activos.has(k)) {
      const b={datos,lista:[],adoptados:new Set()};
      b.iter=abrir(b);
      activos.set(k,b);
    }
    const sinCopias = [];
    while (bajas.length && presupuesto>0) {
      const l=bajas.at(-1);
      const t=l.pop();
      if (!--t.n && !adoptar(t)) sinCopias.push(t);
      presupuesto--;
      if (!l.length) bajas.pop();
    }
    for (const b of activos.values()) while (b.iter && presupuesto>0) {
      const {done,value}=b.iter.next();
      if (done) { b.iter=null; b.porId=null; }
      if (value) b.lista.push(value);
      presupuesto--;
    }
    // Una copia nueva del mismo paso puede recuperar el arco sin perder referencias.
    for (const t of sinCopias) if (!t.n && tramos.get(t.k)===t) eliminar(t);
    return presupuesto>0;
  }
  return {actualizar,nodos,vias};
}
// Al llegar, muestrear por distancia a lo largo de la vista, no por longitud
// de la lista: una cuadra recta puede tener un solo arco entre miles.
export function frente(muestra,p,metros) {
  if (!Number.isFinite(p.yaw)) return;
  const x=p.x-Math.sin(p.yaw)*metros,z=p.z-Math.cos(p.yaw)*metros;
  let mejor=36, candidato;
  for(const e of muestra) {
    const s=Math.max(1,Math.min(e.length-1,(x-e.a.x)*e.dx+(z-e.a.z)*e.dz));
    const d=(x-e.a.x-s*e.dx)**2+(z-e.a.z-s*e.dz)**2;
    if(d<mejor) { mejor=d; candidato={e,s}; }
  }
  return candidato;
}
