import * as T from 'three';
import { altura, centros, cipreses, formas, marcadores, malla, postes, tierra } from './suelo.js';

// Modelos propios. El trazado es vectorial; no se usan imágenes del parque.
export function maqueta() {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(51,1,.1,550);
  scene.background=new T.Color(0x94cbd9);
  scene.fog=new T.Fog(0xbde0dd,55,180);
  const sol=new T.DirectionalLight(0xffefd8,2.1);
  sol.position.set(-18,24,8);
  scene.add(sol,new T.HemisphereLight(0xfffaff,0xacc5ca,1.7));
  const mate=color=>new T.MeshLambertMaterial({color,flatShading:true});
  function base(nombre,y,color) {
    const curva=new T.Shape(formas[nombre].map(([x,z])=>new T.Vector2(x,-z)));
    const zona=new T.Mesh(new T.ShapeGeometry(curva),mate(color));
    zona.rotation.x=-Math.PI/2; zona.position.y=y; scene.add(zona);
  }
  base('parque',-.08,0x81b664);base('lago',-.05,0x258895);
  base('taj',-.02,0xc88963);base('castillo',-.02,0xd89962);base('mapa',-.02,0x208eaa);
  const vertices=[], colores=[], tinta=new T.Color();
  for(let i=-36;i<36;i++) for(let j=-33;j<33;j++) {
    const x=i*malla,z=j*malla;
    if(!tierra(x,z) && !tierra(x+malla,z) && !tierra(x,z+malla) && !tierra(x+malla,z+malla)) continue;
    for(const [a,b] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
      const u=(i+a)*malla,v=(j+b)*malla,y=altura(u,v);
      vertices.push(u,y,v);
      tinta.set(y>.85?0xffefcf:y>.54?0xb78a52:y>.32?0x548449:y>.05?0x94bc50:0xf4d181);
      colores.push(tinta.r,tinta.g,tinta.b);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colores,3));
  geo.computeVertexNormals();
  scene.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,flatShading:true})));

  const tipos={caja:new T.BoxGeometry(),torre:new T.CylinderGeometry(.5,.5,1,10),
    techo:new T.ConeGeometry(.5,1,10),bola:new T.SphereGeometry(.5,12,8)};
  const lotes=new Map(), pieza=new T.Object3D();
  function poner(x,y,z,w,h,d,color,tipo='caja',giro=0) {
    pieza.position.set(x,y,z); pieza.rotation.y=giro; pieza.scale.set(w,h,d); pieza.updateMatrix();
    if(!lotes.has(tipo)) lotes.set(tipo,[]);
    lotes.get(tipo).push([pieza.matrix.clone(),color]);
  }
  const marfil=0xfff5dc, oro=0xffb52c, sombra=0x203c51, rojo=0xb74132;
  const [tx,tz]=centros.taj;
  // Jardines y acceso de la maqueta, no rutas tomadas de un plano.
  for(const [x,z] of cipreses) {
    poner(x,.55,z,.38,1.3,.38,0x714328,'torre');
    poner(x,2.1,z,1.5,4,1.5,0x275f44,'techo');
  }
  poner(tx,-.045,tz+28,11,.03,28,0xe5bd89);
  poner(tx,-.015,tz+32,4,.03,17,0x389ebb);
  function cupula(x,y,z,r) {
    poner(x,y,z,r,r,r,marfil,'bola');
    poner(x,y+r*.45,z,r*.72,r*.5,r*.72,marfil,'techo');
    poner(x,y+r*.77,z,r*.09,r*.42,r*.09,oro,'torre');
  }
  poner(tx,.45,tz,20,1,20,marfil);
  poner(tx,4,tz,13,6.2,12,marfil);
  poner(tx,4.6,tz+5,5,7.2,3,0xeccba1);
  cupula(tx,9,tz,6.5);
  for(const s of [-1,1]) for(const q of [-1,1]) {
    const x=tx+s*9,z=tz+q*9;
    poner(x,5,z,1.25,9,1.25,marfil,'torre');
    for(const y of [4,7,9.5]) poner(x,y,z,1.65,.28,1.65,0xd2a46c,'torre');
    cupula(x,10.3,z,1.6); cupula(tx+s*4.6,7.8,tz+q*4,2.5);
  }
  for(const a of [-5,-3.3,0,3.3,5]) {
    const r=a===0?3.4:1,z=tz+(a===0?6.55:6.05);
    poner(tx+a,2.9,z,r,4,.1,sombra);poner(tx+a,4.9,z,r,r,.1,sombra,'bola');
  }
  const [cx,cz]=centros.castillo;
  poner(cx,2,cz,5.6,4.1,10,0xdb9361);
  poner(cx,4,cz,3.7,6,4,0xf2bc73);
  poner(cx,8.2,cz,5.2,3.6,5.2,rojo,'techo');
  poner(cx,1,cz+5,1.9,2.4,.2,sombra);poner(cx,2.2,cz+5,1.9,2,.2,sombra,'bola');
  for(let i=-3;i<=3;i++) poner(cx+i*.76,4.25,cz+4.8,.45,.6,.5,0xf6c385);
  for(const a of [-1,1]) for(const b of [-1,1]) {
    const x=cx+a*2.35,z=cz+b*4.8;
    poner(x,2.65,z,2,5.5,2,0xf0b176,'torre');
    poner(x,6.6,z,2.7,3,2.7,rojo,'techo');
    poner(x,4,z+1,.32,1,.13,sombra);
    poner(x,8.2,z,.24,.35,.24,oro,'bola');
  }
  for(const [x,z] of postes) poner(x,2,z,.52,4,.52,0xc2b7a3);
  for(let i=1;i<formas.riel.length;i++) {
    const [x,z]=formas.riel[i-1],[u,v]=formas.riel[i], giro=Math.atan2(z-v,u-x);
    poner((x+u)/2,4,(z+v)/2,Math.hypot(u-x,v-z)+.2,.46,.74,sombra,'caja',giro);
    if(i!==9) continue;
    // Tren de exposición, sin simular un servicio de transporte.
    for(const a of [-5,0,5]) {
      const px=(x+u)/2+a*Math.cos(giro),pz=(z+v)/2-a*Math.sin(giro);
      poner(px,5.25,pz,4.8,2,2,oro,'caja',giro);
      poner(px,6.25,pz,4.8,.2,2,marfil,'caja',giro);
      for(const b of [-1.5,0,1.5]) poner(px+b*Math.cos(giro),5.55,pz-b*Math.sin(giro),1.25,.84,2.04,sombra,'caja',giro);
    }
  }
  for(const [nombre,x,z] of marcadores) {
    const y=altura(x,z);
    poner(x,y+.9,z,.09,1.8,.09,marfil,'torre');
    poner(x,y+1.8,z,.8,.8,.8,nombre==='Bogotá'?0xff3926:oro,'bola');
  }
  for(const [tipo,lote] of lotes) {
    const mesh=new T.InstancedMesh(tipos[tipo],mate(0xffffff),lote.length);
    lote.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c));});
    scene.add(mesh);
  }
  const guia=new T.Group(); scene.add(guia);
  function parte(tipo,color,x,y,z,w,h,d) {
    const m=new T.Mesh(tipos[tipo],mate(color)); m.position.set(x,y,z);m.scale.set(w,h,d);guia.add(m);return m;
  }
  parte('torre',rojo,0,.63,0,.52,.56,.52);
  parte('bola',0xb97447,0,1,0,.45,.48,.45);
  parte('torre',oro,0,1.2,0,.74,.08,.74);parte('torre',oro,0,1.31,0,.46,.2,.46);
  parte('caja',sombra,0,.7,-.24,.36,.38,.2);
  const pies=[-.13,.13].map(x=>parte('caja',sombra,x,.18,0,.17,.4,.19));
  let fase=0;
  function enfocar(p,aspecto,distancia) {
    fase+=distancia*6;
    pies[0].position.z=distancia?Math.sin(fase)*.14:0; pies[1].position.z=-pies[0].position.z;
    guia.position.set(p.x,altura(p.x,p.z),p.z);guia.rotation.y=p.yaw;
    const alto=aspecto<1, mapa=Math.abs(p.x)<11 && Math.abs(p.z)<8;
    const taj=Math.hypot(p.x-tx,p.z-tz)<40;
    const escala=alto?1.55:1;
    camera.aspect=aspecto;camera.updateProjectionMatrix();
    if(mapa) {
      camera.position.set(p.x,17*escala,p.z+8*escala);
      camera.lookAt(p.x,0,p.z-3.6);
    } else {
      const zoom=escala*(taj?1.85:1);
      camera.position.set(p.x,14*zoom,p.z+18*zoom);
      camera.lookAt(p.x,taj?7:3.3,p.z-(taj?16:9));
    }
  }
  return {scene,camera,enfocar};
}
