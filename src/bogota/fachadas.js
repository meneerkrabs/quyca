import { Color, ShapeUtils, Vector2 } from 'three';
import { frentes } from './carrera3.js';

// Cruce con la Calle 11 en metros nacionales. El índice de la huella, el orden
// de los vértices y el retiro son distintos en la muestra y el mapa nacional.
const X = 865683.597, Z = 990075.1704;
// Huella de referencia, lado (+1 oriente), abscisas extremas desde la esquina.
const anclas = [
  [37537,1,-99.4,-91.3], [37586,1,26.2,44.1], [40500,-1,-110.7,-86.4],
  [40501,1,-89.4,-71.9], [40503,1,-71.9,-58.1], [40508,1,-58.1,-49.9],
  [40509,-1,-71.9,-58.4], [40531,1,-49.9,-40.5], [40534,-1,-58.4,-43.6],
  [40538,1,-40.5,-21.4], [40548,1,-21.4,-3.2], [40670,-1,-24.8,-4.9],
  [40675,1,4.3,26.1], [40681,-1,5,36],
];
function arista(ring) {
  const ang=(ring[0][1]>Z ? 32 : 34)*Math.PI/180;
  const lateral=([i,j])=>(i-X)*Math.cos(ang)+(j-Z)*Math.sin(ang);
  const abscisa=([i,j])=>(i-X)*Math.sin(ang)-(j-Z)*Math.cos(ang);
  const borde=ring.filter(p=>Math.abs(lateral(p))<5.8).sort((a,b)=>abscisa(a)-abscisa(b));
  return { lateral, abscisa, borde };
}
export function identificar(t, v) {
  if (t.ix !== -741 || t.iz !== 45) return;
  const ids = new Map();
  for (const b of v.buildings) {
    const [[x,z]] = b.ring;
    if (Math.abs(x-X)>85 || Math.abs(z-Z)>115) continue;
    const { lateral, abscisa, borde } = arista(b.ring);
    if (borde.length < 2) continue;
    const lado = Math.sign(lateral(borde[0]));
    const inicio = abscisa(borde[0]), fin = abscisa(borde.at(-1));
    const a = anclas.find(([,s,l,r]) => lado===s && Math.abs(inicio-l)<.35 && Math.abs(fin-r)<.35);
    if (a) ids.set(b.id, a[0]);
  }
  if (ids.size !== anclas.length || new Set(ids.values()).size !== anclas.length) return;
  // Los dos vacíos participan en colisiones sin cambiar el inventario ni la
  // densidad de la tesela descargada.
  const rellenos = [];
  const a = 32*Math.PI/180, u = Math.sin(a), w = Math.cos(a);
  for (const [id,inicio,fin,fondo] of [[54467018,-86.3,-72,9],[54464097,-43.6,-24.8,8]]) {
    const ring = [[inicio,3],[fin,3],[fin,fondo],[inicio,fondo]].map(([s,d]) =>
      [X+s*u-d*w, Z-s*w-d*u]);
    rellenos.push({id, ring, holes:[], n:1, levels:1});
    ids.set(id,id);
  }
  return {ids, rellenos};
}

// Un lote por bloque, con normales planas y UV en metros, sin objetos por ventana.
export function construir(t, casas, ids, x, z, detalle) {
  const puntos=[], colores=[], uv=[], indices=[], color=new Color();
  function cara(vertices, tono) {
    const k=puntos.length/3;
    color.setHex(tono);
    const [a,h,b]=vertices[0], [c,m,d]=vertices[1], [e,n,f]=vertices[2];
    const horizontal=Math.abs((c-a)*(f-b)-(e-a)*(d-b))>Math.abs(m-h)+Math.abs(n-h);
    for (const [i,y,j] of vertices) {
      puntos.push(i-x,y,j-z);
      colores.push(color.r*255,color.g*255,color.b*255);
      if (horizontal) uv.push((i-x)/2,(j-z)/2);
      else uv.push((i-x-j+z)/3,y/2);
    }
    for(let i=2;i<vertices.length;i++) indices.push(k,k+i-1,k+i);
  }
  for (const casa of casas) {
    const fichas=frentes.filter(f=>f.huella===ids.get(casa.id));
    const ring=casa.ring;
    const {lateral,borde}=arista(ring);
    if (borde.length<2) throw Error('Falta la arista de la Carrera 3');
    const [a,b]=borde[0], [c,d]=borde.at(-1), largo=Math.hypot(c-a,d-b);
    const u=(c-a)/largo, v=(d-b)/largo, lado=Math.sign(lateral(borde[0]));
    const suelo=t.height((a+c)/2,(b+d)/2), alto=Math.min(...fichas.map(f=>f.altura));
    const techo=([i,j])=>[i,suelo+alto,j], base=([i,j])=>[i,suelo-4,j];
    for (const tri of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]))
      cara(tri.map(i=>techo(ring[i])),0x935339);
    ring.forEach((p,i)=>{
      const q=ring[(i+1)%ring.length];
      if (!borde.includes(p) || !borde.includes(q)) cara([base(p),base(q),techo(q),techo(p)],fichas[0].pared);
    });
    // Eje local hacia el norte; profundidad positiva hacia la calle.
    const punto=(s,h,r)=>[a+u*s+lado*v*r,suelo+h,b+v*s-lado*u*r];
    // Ondulación de pocos milímetros; mantener rectos los cantos de los vanos.
    function panete(i,j,y,h,tono) {
      if (!detalle || j-i<.55 || h-y<.42) return plano(i,j,y,h,0,tono);
      const m=punto((i+j)/2,(y+h)/2,.009*Math.sin(i*13+h*7));
      const esquinas=[punto(i,y,0),punto(j,y,0),punto(j,h,0),punto(i,h,0)];
      esquinas.forEach((p,k)=>cara([p,esquinas[(k+1)%4],m],tono));
    }
    function plano(i,j,y,h,r,color) {
      if(j>i && h>y) cara([punto(i,y,r),punto(j,y,r),punto(j,h,r),punto(i,h,r)],color);
    }
    function caja(i,j,y,h,r,f,color) {
      plano(i,j,y,h,f,color);
      for(const s of [i,j]) cara([punto(s,y,r),punto(s,h,r),punto(s,h,f),punto(s,y,f)],color);
      for(const k of [y,h]) cara([punto(i,k,r),punto(j,k,r),punto(j,k,f),punto(i,k,f)],color);
    }
    if (detalle) {
      const n=Math.ceil(largo/.43);
      const metal=0x443b38;
      for(const m of [.035,largo-.035]) caja(m-.025,m+.025,3.31,3.54,0,.46,metal);
      for(let k=0;k<2;k++) {
        const y=3.34+.15*k;
        const hilo=(s,h)=>punto(s,y+h-.23*Math.sin(Math.PI*s/largo),.36+k*.06);
        for(let i=0;i<8;i++) {
          const m=i*largo/8, n=(i+1)*largo/8;
          cara([hilo(m,0),hilo(n,0),hilo(n,.017),hilo(m,.017)],metal);
        }
      }
      if (largo>12) {
        caja(.66,.73,2.98,3.05,0,.53,metal);
        caja(.58,.81,2.67,2.97,.31,.54,0xe7be86);
        for(const y of [2.63,2.97]) caja(.54,.85,y,y+.05,.27,.58,metal);
        for(const m of [.57,.79]) caja(m,m+.026,2.68,2.98,.54,.56,metal);
      }
      for(let k=0;k<n;k++) {
        const s=largo*k/n, e=largo*(k+1)/n;
        const piso=(m,r,h)=>{
          const [i,,j]=punto(m,0,r);
          return [i,t.height(i,j)+h,j];
        };
        for(let j=0;j<4;j++) {
          const i=j*.25, f=i+.245;
          cara([piso(s,i,.14),piso(e-.006,i,.14),piso(e-.006,f,.14),piso(s,f,.14)],
            [0xc4866d,0xd89b81,0xd69c85,0xc18b7a,0xce957e][(k*3+j*j+k*j)%5]);
        }
        if (k%11===3) {
          cara([piso(s,.54,.144),piso(e,.54,.144),piso(e,.87,.144),piso(s,.87,.144)],0x594e42);
          for(let j=0;j<6;j++) {
            const m=s+j*.07;
            cara([piso(m,.54,.148),piso(m+.027,.54,.148),piso(m+.027,.87,.148),piso(m,.87,.148)],0x85796a);
          }
        }
        cara([piso(s,1,.14),piso(e,1,.14),piso(e,1,.04),piso(s,1,.04)],0x807167);
      }
    }
    for(const ficha of fichas) {
      const {pared,zocalo,altura,remate}=ficha;
      const l=largo*ficha.desde, r=largo*ficha.hasta, niveles=ficha.vanos.split('/');
      if (altura>alto) {
        // Cerrar el cuerpo superior cuando una misma huella reúne casas de distinta altura.
        const fondo=-Math.min(5,...ring.map(p=>Math.abs(lateral(p))).filter(d=>d>6).map(d=>d-5));
        for(const s of [l,r]) cara([punto(s,alto,0),punto(s,alto,fondo),punto(s,altura,fondo),punto(s,altura,0)],pared);
        plano(l,r,alto,altura,fondo,pared);
        cara([punto(l,altura,0),punto(r,altura,0),punto(r,altura,fondo),punto(l,altura,fondo)],0x935339);
      }
      function muro(i,j,y,h) {
        plano(i,j,y,Math.min(.8,h),0,zocalo);
        panete(i,j,Math.max(.8,y),h,pared);
        if (detalle && y<.2 && j-i>.25) {
          const altura=.22+.09*Math.sin(i*13), oscuro=new Color(zocalo).multiplyScalar(.74).getHex();
          cara([punto(i,-.1,.005),punto(j,-.1,.005),punto(j,altura,.005),punto(i,.24,.005)],oscuro);
        }
      }
      niveles.forEach((fila,n)=>{
        const paso=(r-l)/fila.length, piso=altura/niveles.length, y=n*piso, fin=y+piso;
        [...fila].forEach((tipo,k)=>{
          const i=l+k*paso, j=i+paso, centro=(i+j)/2;
          if(tipo==='-') return muro(i,j,n?y:-4,fin);
          const madera=ficha.huella===40531 && tipo==='p'?0x582b29:
            ficha.foto===45 && lado<0?0xf4efe3:ficha.madera;
          const puerta='pgbt'.includes(tipo), ancho=Math.min(paso*.84,tipo==='g'||tipo==='t'?3.5:puerta?1.18:1.12);
          const iz=centro-ancho/2, de=centro+ancho/2;
          const pie=y+(puerta?.12:tipo==='r'?1.5:1.06), dintel=y+Math.min(piso-.45,puerta?2.66:2.84);
          muro(i,iz,n?y:-4,fin); muro(de,j,n?y:-4,fin);
          muro(iz,de,n?y:-4,pie); muro(iz,de,dintel,fin);
          caja(iz,de,pie,dintel,0,-.16,puerta&&tipo!=='t'?madera:ficha.huella===40531?0x39735a:0x26312e);
          if(!detalle) return;
          const moldura=ficha.foto===45 && lado<0 || ficha.foto===46 && lado>0;
          const marco=moldura?0xf9f2e6:madera;
          if (moldura) {
            const tono=ficha.foto===45?0xb3d5d2:0xfaf4ea;
            caja(i,i+.16,.12,altura-.32,0,.09,tono);
            caja(i-.03,i+.19,altura-.48,altura-.34,.09,.13,marco);
            for(let j=0;j<3;j++) caja(i,i+paso,altura-.38+j*.08,altura-.3+j*.08,0,.12+j*.04,marco);
          }
          if(tipo==='a'||moldura) {
            const radio=ancho/2, flecha=tipo==='a'?radio:.18;
            const arco=(q,borde)=>punto(centro+(radio+borde)*Math.cos(q),dintel-flecha+(flecha+borde)*Math.sin(q),.08);
            for(let j=0;j<10;j++) {
              const a=j*Math.PI/10,b=(j+1)*Math.PI/10;
              cara([arco(a,0),arco(b,0),arco(b,.09),arco(a,.09)],marco);
              cara([arco(a,0),arco(b,0),punto(centro+radio*Math.cos(b),dintel+.09,.075),
                punto(centro+radio*Math.cos(a),dintel+.09,.075)],pared);
            }
          }
          if (ficha.huella===40531 && tipo==='p') {
            for(let m=iz+.12;m<de;m+=.15) plano(m,m+.014,pie,dintel,-.13,0x281a1b);
            for(let h=pie+.17;h<dintel;h+=.57) caja(iz,de,h,h+.029,.035,.065,0x593e33);
            plano(iz-.89,iz-.28,.36,.87,.02,0x292325);
            for(let h=.39;h<.9;h+=.15) plano(iz-.9,iz-.27,h,h+.02,.04,0x898279);
          }
          for(const s of [iz,de,centro]) caja(s-.042,s+.042,pie,dintel,-.16,.025,madera);
          for(const h of moldura||tipo==='a'?[pie]:[pie,dintel]) caja(iz-.08,de+.08,h-.06,h+.06,-.1,.065,madera);
          for(let h=pie+.48;h<dintel;h+=.48) plano(iz,de,h,h+.036,-.14,madera);
          if(tipo==='v'||tipo==='r') for(let s=iz;s<de;s+=.15) caja(s,s+.024,pie-.12,dintel+.12,.065,.09,0x493628);
          if(tipo==='v'||tipo==='r') {
            for(let h=pie+.1;h<dintel;h+=.44) caja(iz-.1,de+.1,h,h+.022,.09,.115,0x42322a);
            if(ficha.huella===40531 || ficha.huella===37586) {
              caja(centro-.2,centro+.2,pie,pie+.3,-.09,.065,0x984f36);
              for(let q=0;q<36;q++) {
                const y=pie+.28+q*.031, m=centro+.09*Math.sin(k*7+y*6), s=.15*Math.sin(q*2.4+k);
                cara([punto(m,y,.04),punto(m+s*.5,y+.092,.03),punto(m+s,y+.11,.05),punto(m+s*.6,y+.02,.05)],
                  q%13===k?0xdf3827:q%2?0x35612f:0x699b49);
              }
            }
          }
          if(tipo==='s') {
            for(const s of [iz,centro]) {
              caja(s+.05,s+ancho/2-.05,pie,dintel,-.13,-.07,0xd5cfc4);
              caja(s+ancho/4-.019,s+ancho/4+.019,pie,dintel-.24,-.07,-.025,0xfff8ee);
              for(let h=pie+.12;h<dintel;h+=.6) caja(s,s+ancho/2,h,h+.04,-.07,-.01,0xfff8ee);
            }
          }
          if(tipo==='b'||tipo==='s') {
            const vuelo=tipo==='b'?.68:.16;
            for(const h of [pie,pie+.48]) caja(iz-.14,de+.14,h-.07,h,0,vuelo,marco);
            for(let s=iz-.08;s<=de+.08;s+=.16) caja(s,s+.05,pie,pie+.44,vuelo-.06,vuelo,marco);
          }
        });
      });
      if (detalle) {
        // Sombra de contacto junto al alero y al arranque del muro.
        const ancho=.29;
        const sombra=new Color(pared);
        for (let j=0;j<8;j++) {
          const h=altura-.14-j*ancho/8;
          plano(l,r,h-ancho/8,h,.012,sombra.setHex(pared).multiplyScalar(.4+.08*j).getHex());
        }
        caja(r-.13,r-.055,.12,altura,0,.095,0x503e32);
        if(remate==='teja') for(let s=l+.18;s<r-.1;s+=.54)
          caja(s,s+.095,altura-.25,altura-.14,0,.61,0x493426);
      }
      const vuelo=remate==='teja'?.65:.24;
      caja(l,r,altura-.14,altura,0,vuelo,remate==='teja'?0x573c28:0xebdecb);
      if (remate==='fronton') {
        const perfil=[l,(l+r)/2-1.4,(l+r)/2,(l+r)/2+1.4,r];
        for(let j=1;j<perfil.length;j++) {
          const a=perfil[j-1],b=perfil[j],h=altura+(j===3?.8:.28),k=altura+(j===2?.8:.28);
          cara([punto(a,altura,0),punto(b,altura,0),punto(b,k,0),punto(a,h,0)],pared);
          cara([punto(a,h,0),punto(b,k,0),punto(b,k+.09,0),punto(a,h+.09,0)],0xe8e2d9);
        }
        caja(l,r,3.5,3.59,0,.11,0xc6d6dd);
      }
      if(detalle && remate==='teja') {
        for(let s=l;s<r-.16;s+=.2) {
          for(let k=0;k<5;k++) {
            const teja=(j,d)=>punto(s+.1+.1*Math.cos(j*Math.PI/5),altura+.1*Math.sin(j*Math.PI/5)+(.72-d)*.24,d);
            cara([teja(k,-.4),teja(k+1,-.4),teja(k+1,vuelo+.06),teja(k,vuelo+.06)],k<3?0xb56845:0x924b33);
          }
        }
        caja(l,r,altura-.09,altura+.02,vuelo,vuelo+.06,0x443f38);
      }
    }
  }
  return {position:new Float32Array(puntos),color:new Uint8ClampedArray(colores),panete:new Float32Array(uv),
    index:puntos.length>196605?new Uint32Array(indices):new Uint16Array(indices)};
}
