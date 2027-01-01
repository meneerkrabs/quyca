import * as T from 'three';
import { superficie } from './parque.js';

const medio=([x,z],[u,v])=>[(x+u)/2,(z+v)/2];
const largo=([x,z],[u,v])=>Math.hypot(x-u,z-v);
export function equipamiento(a,poner) {
  const {d,suelo}=a, vertices=[], colores=[], indices=[], color=new T.Color();
  const metal=0x384b48, madera=0x926344, blanco=0xece6d9;
  function punto(x,y,z) {
    vertices.push(x,suelo+y,z);
    colores.push(color.r,color.g,color.b);
  }
  function piso(p,h,c) {
    const g=superficie(p,[],h), k=vertices.length/3;
    color.setHex(c);
    for(const i of g.index.array) indices.push(k+i);
    const b=g.attributes.position;
    for(let i=0;i<b.count;i++) punto(b.getX(i),h,b.getZ(i));
    g.dispose();
  }
  function cara(a,b,c,d) {
    const i=vertices.length/3;
    for(const p of [a,b,c,d]) punto(...p);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function tramo([x,z],[u,v],ancho,h,c,alto=0) {
    const l=Math.hypot(u-x,v-z);
    if(!l)return;
    const dx=(v-z)*ancho/(2*l), dz=(x-u)*ancho/(2*l);
    color.setHex(c);
    const p=[[x+dx,h,z+dz],[u+dx,h,v+dz],[u-dx,h,v-dz],[x-dx,h,z-dz]];
    cara(...p);
    if(alto) for(let i=0;i<4;i++) {
      const [a,b,f]=p[i], [j,k,m]=p[(i+1)%4];
      cara(p[i],p[(i+1)%4],[j,k-alto,m],[a,b-alto,f]);
    }
  }
  function caja(x,z,w,l,h,alto,c) {tramo([x-w/2,z],[x+w/2,z],l,h,c,alto);}
  function baranda(a,b,h) {
    for(const y of [.48,.98]) tramo(a,b,.065,h+y,metal,.065);
    const n=Math.ceil(largo(a,b)/3);
    for(let i=0;i<n;i++) caja(a[0]+i*(b[0]-a[0])/n,a[1]+i*(b[1]-a[1])/n,.075,.075,h+1,1,metal);
  }
  for(const [,p,w,material,,,tipo] of [...d.senda,...d.puente]) {
    const puente=d.puente.some(e=>e[1]===p);
    const c=puente?madera:tipo==='cycleway'?0x99594a:/asphalt|paved|concrete/.test(material)?0x999894:0xaf9c81;
    for(let i=1;i<p.length;i++) {
      const a=p[i-1], b=p[i], l=largo(a,b);
      if(!l)continue;
      if(!puente) tramo(a,b,w+.65,.052,0xa89968);
      tramo(a,b,w,puente?.16:.07,c,puente?.3:0);
      if(puente) for(const lado of [-1,1]) {
        const mover=([x,z])=>[x+lado*(a[1]-b[1])*w/(2*l),z+lado*(b[0]-a[0])*w/(2*l)];
        baranda(mover(a),mover(b),.16);
      }
    }
  }
  for(const [,p] of d.reja) for(let i=1;i<p.length;i++) baranda(p[i-1],p[i],0);
  for(const [,p] of d.plaza) piso(p,.061,0xaaa49d);
  for(const [,p,tipo] of d.cancha) {
    piso(p,.08,tipo==='beachvolleyball'?0xd8bf91:tipo==='tennis'?0x8f5d43:0x588457);
    for(let i=1;i<p.length;i++) tramo(p[i-1],p[i],.13,.105,blanco);
    if(p.length!==5) continue;
    const k=largo(p[0],p[1])<largo(p[1],p[2])?0:1;
    const [u,v,b,c]=Array.from({length:4},(_,i)=>p[(i+k)%4]);
    tramo(medio(u,c),medio(v,b),.13,.11,blanco);
    if(!/soccer|futsal/.test(tipo)) {
      tramo(medio(u,c),medio(v,b),.04,tipo==='tennis'?1:2.3,metal,.7);
      continue;
    }
    for(const [x,z] of [medio(u,v),medio(b,c)]) {
      const poste=f=>[x+(v[0]-u[0])*f/largo(u,v),z+(v[1]-u[1])*f/largo(u,v)];
      for(const f of [-1.5,1.5]) caja(...poste(f),.12,.12,2.2,2.2,blanco);
      tramo(poste(-1.5),poste(1.5),.12,2.2,blanco,.12);
    }
  }
  for(const [id,p] of d.edificio) {
    const templo=id===24237094, concha=id===886809285, h=templo?9:concha?7:3.7;
    piso(p,h,templo?0xe1d8bb:0x884e38);
    for(let i=1;i<p.length;i++) {
      const [x,z]=p[i];
      if(templo || concha) caja(x,z,.54,.54,h,h,blanco);
      else tramo(p[i-1],p[i],.26,h,0xc09875,h);
    }
    if(templo) {
      caja(68,-220,.48,.48,23,15,blanco);
      caja(68,-220,7,.49,20,.55,blanco);
    }
  }
  // Estructura desmontable estimada, sin marcas ni espectáculo permanente.
  caja(442,-355,33,16,1.4,1.4,metal);
  for(const x of [427,457]) for(const z of [-362,-348]) caja(x,z,.54,.54,13,13,metal);
  caja(442,-355,34,17,13,.6,blanco);
  for(const [,[[x,z]]] of d.entrada) {
    for(const lado of [-1,1]) caja(x+lado*3,z,.38,.38,3.4,3.4,metal);
    caja(x,z,6.6,.5,3.65,.5,0x37654d);
  }
  for(const [id,p] of d.juego) {
    if(p.length<3)continue;
    piso(p,.08,[0xc5986c,0x588d9c,0x846c62][id%3]);
    const [x,z]=medio(p[0],p[Math.floor(p.length/2)]);
    for(const i of [-1,1]) for(const j of [-1,1]) caja(x+i,z+j,.13,.13,2.8,2.8,0x288aaa);
    caja(x,z,2.4,2.4,2.9,.22,0xe6a735);
    caja(x,z,2.2,2.2,1.25,.21,0xd35635);
    for(let i=0;i<7;i++) caja(x+1+i*.3,z,.35,.85,1.25-i*.17,.16,0xe6a735);
  }
  for(const [x,z] of a.bancas) {
    for(const u of [-.68,.68]) {
      caja(x+u,z,.11,.48,.45,.45,metal);
      caja(x+u,z+.29,.07,.07,.95,.62,metal);
    }
    for(let i=0;i<4;i++) caja(x,z-.21+i*.14,1.86,.123,.49,.07,madera);
    for(const h of [.71,.91]) caja(x,z+.25,1.86,.08,h,.16,madera);
  }
  for(const [,[[x,z]]] of d.basura) caja(x,z,.52,.52,.93,.93,metal);
  for(const [,[[x,z]]] of d.luz) {
    caja(x,z,.11,.11,5,5,metal);
    caja(x,z,.78,.42,5.1,.2,blanco);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colores,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  poner('Equipamiento',g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
}