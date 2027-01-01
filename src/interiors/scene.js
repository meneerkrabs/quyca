import * as T from 'three';
import { products } from './rules.js';

// Cada lote comparte geometría y material. Los carteles usan letras del sistema.
export function workshop(root) {
  const boxes = [], rounds = [];
  const box = (...args) => boxes.push(args);
  const round = (...args) => rounds.push(args);
  function sign(text,x,y,z,width,height,bg,ink='white',yaw=0) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.max(64,Math.round(512*height/width));
    const g = canvas.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0,0,512,canvas.height);
    g.fillStyle = ink;
    g.font = `bold ${canvas.height*.64}px system-ui`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text,256,canvas.height*.48,470);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}));
    mesh.position.set(x,y,z);
    mesh.rotation.y = yaw;
    root.add(mesh);
  }
  function finish() {
    for (const rows of [boxes,rounds]) {
      if (!rows.length) continue;
      const geometry = rows === boxes ? new T.BoxGeometry() : new T.SphereGeometry(.5,10,7);
      const mesh = new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),rows.length);
      rows.forEach(([x,y,z,w,h,d,color],i) => {
        mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
        mesh.setColorAt(i,new T.Color(color));
      });
      root.add(mesh);
    }
    return root;
  }
  return {box,round,sign,finish};
}

export function facade(shop,space) {
  const group = new T.Group();
  const [x,z,yaw] = shop.puerta;
  group.position.set(x,space.ground(x,z),z);
  group.rotation.y = yaw;
  const {box,sign,finish} = workshop(group);
  box(0,1.55,.12,5.6,3.5,.18,'#fff0d1');
  box(0,1.16,.23,1.66,2.55,.08,'#123847');
  for (const side of [-1,1]) {
    box(.39*side,1.16,.28,.72,2.34,.04,'#336374');
    box(.13*side,1.12,.34,.045,.53,.07,'#ffcc62');
    box(1.79*side,1.32,.26,1.59,1.8,.08,'#335664');
    if (shop.lodging) {
      for (let j=0;j<6;j++) box(1.79*side,.62+j*.275,.32,1.6,.09,.08,shop.color);
      continue;
    }
    for (let j=0;j<3;j++) {
      box(1.79*side,.55+j*.5,.32,1.6,.055,.07,'#ffe3ae');
      for (let k=0;k<6;k++) box(1.79*side-.59+.235*k,.73+j*.5,.32,.18,.29,.05,
        ['#de7548','#e5bc54','#68b5ae'][(j+k)%3]);
    }
  }
  box(0,2.53,.48,5.75,.14,.87,shop.color);
  // La cortina recogida comparte el marco y el lote de la entrada real.
  if (!shop.lodging) for (let j=0;j<4;j++) box(0,2.31+j*.047,.35,1.68,.039,.08,'#a3acac');
  if (shop.locales) sign(shop.nombre,0,2.89,.24,4.35,.54,shop.color);
  else sign(shop.nombre,0,2.98,.24,shop.lodging?4.35:5.6,.72,shop.color);
  sign('ENTRADA',0,2.05,.32,1.42,.28,'#fff2c2','#153144');
  return finish();
}

export function room(shop) {
  const root = new T.Group();
  const {box,round,sign,finish} = workshop(root);
  const {ancho:w,fondo:d,color,mostrador} = shop;
  const cream = '#fff2d8', dark = '#193d45', wood = '#bf7145', sun = '#ffca4f';
  box(0,-.06,-d/2,w,.1,d,'#adaca2');
  for(let x=0;x<w;x++) for(let z=0;z<d;z++)
    box(x+.5-w/2,-.028,-z-.5,.984,.05,.984,(x+z)%2 ? '#f3e6cb':'#e9dcc0');
  box(0,3.83,-d/2,w,.1,d,cream);
  for (const side of [-1,1]) {
    const x = (w+.1)*side/2, z = side>0 ? .05 : -d-.05;
    for (const [y,h,c] of [[.63,1.26,color],[1.32,.12,sun],[2.59,2.42,cream]]) {
      box(x,y,-d/2,.1,h,d,c);
      box(0,y,z,w,h,.1,c);
    }
    for(let k=1;k<d;k+=2) {
      box(x-side*.1,2.52,-k,.14,1.52,1.76,dark);
      box(x-side*.18,2.52,-k,.04,1.38,1.62,'#a2dfdf');
      box(x-side*.21,2.52,-k,.045,1.4,.06,cream);
    }
    for(let k=1.5;k<d;k+=3) {
      box(side*w*.22,3.71,-k,2,.13,.53,'#8f9e99');
      box(side*w*.22,3.63,-k,1.92,.05,.46,'white');
    }
  }
  box(0,1.2,-.05,1.9,2.4,.1,dark);
  box(0,1.25,-.11,1.7,2.2,.04,'#91c9cd');
  sign('SALIDA',0,2.63,-.05,1.57,.4,color,'white',Math.PI);
  sign(shop.lema,0,2.86,-d+.035,Math.min(w-.2,7),.85,color);
  if (shop.locales) {
    for (const {lado:s,z,color:c,nombre,tipo} of shop.locales) {
      box(s*3.82,1.66,z,.3,3.32,2.92,c);
      box(s*2.7,.48,z,.8,.96,2.8,c);
      box(s*2.7,1,z,.9,.09,2.86,cream);
      box(s*2.98,2.85,z,1.95,.36,2.92,c);
      sign(nombre,s*1.98,2.85,z,2.85,.56,c,'white',-s*Math.PI/2);
      sign(tipo,s*2.65,2.85,z+1.47,2,.56,c);
      for (let i=-1;i<=1;i++) {
        const u=z+i*.62, tint=['#ef7564','#29bfb3','#ffbd32'][i+1];
        if (tipo==='Ropa') {
          box(s*2.62,1.37,u,.08,.54,.36,tint);
          box(s*2.62,1.56,u,.09,.16,.55,tint);
        } else if (tipo==='Taller') {
          for(let j=0;j<12;j++) round(s*2.62+.16*Math.cos(j*.524),1.1,u+.16*Math.sin(j*.524),.09,.09,.09,tint);
        } else {
          round(s*2.62,1.18,u,.25,.28,.25,tipo==='Café'?cream:tint);
          if (tipo==='Perfumes') box(s*2.62,1.35,u,.12,.1,.12,sun);
          if (tipo==='Helados') round(s*2.62,1.34,u,.24,.21,.24,cream);
        }
      }
    }
    const table=shop.mesa;
    box(table.x,.75,table.z,.82,.08,1.1,wood);
    box(table.x,.36,table.z,.15,.72,.15,dark);
    for(const side of [-1,1]) {
      const x=table.x+side*.17,z=table.z+side*.27;
      box(x,.88,z,.15,.18,.15,cream);
      box(x,.975,z,.13,.01,.13,'#48281a');
    }
    box(table.x+.69,.23,table.z,.48,.46,.48,sun);
    for(let i=1;i<d;i++) box(0,.002,-i,.1,.005,.54,color);
    return finish();
  }
  for(const side of [-1,1]) box(side*(w+7)/4,2.86,-d+.02,Math.max(.1,(w-7)/2),.85,.03,color);

  function stock(id,x,y,z) {
    const [,,,shape,c] = products[id];
    if (shape === 'botella') {
      round(x,y+.15,z,.171,.31,.171,c);
      round(x,y+.26,z,.15,.11,.15,c);
      box(x,y+.32,z,.074,.06,.074,dark);
      round(x,y+.14,z,.18,.12,.18,cream);
    } else if (shape === 'bolsa') {
      box(x,y+.16,z,.185,.32,.16,c);
      box(x,y+.305,z,.2,.04,.18,cream);
      round(x,y+.16,z+.081,.12,.12,.02,sun);
    } else {
      round(x,y+.095,z,.19,.18,shape==='pan'?.36:.2,c);
      if (shape === 'fruta') round(x+.03,y+.18,z,.09,.035,.05,color);
      else for(let k=-1;k<=1;k++) round(x,y+.18,z+k*.08,.1,.02,.025,cream);
    }
  }
  if (shop.dining) {
    box(0,.74,-4,1.48,.09,3.2,wood);
    box(0,.79,-4,.42,.015,3.19,color);
    for (const side of [-1,1]) {
      for (const z of [-5.4,-2.6]) box(.61*side,.36,z,.09,.72,.09,dark);
      for (const z of [-5,-4,-3]) {
        const x=side*1.08;
        box(x,.44,z,.52,.09,.53,sun);
        for (const a of [-1,1]) for (const b of [-1,1])
          box(x+a*.21,.22,z+b*.21,.055,.44,.055,dark);
        box(x+side*.24,.72,z,.07,.5,.5,color);
        box(.48*side,.798,z,.47,.02,.65,cream);
        round(.48*side,.82,z,.39,.055,.39,'white');
        round(.32*side,.94,z-.25,.12,.27,.12,'#ff9343');
      }
      for (let k=0;k<4;k++) round(.09*side,.845,-4+k*.17,.16,.09,.15,sun);
      box(side*2.7,.45,-6,.62,.9,.62,wood);
      for (let k=-2;k<=2;k++) round(side*2.7+k*.14,1.2,k*.12-6,.31,1.35-Math.abs(k)*.23,.33,k%2?'#54a95d':'#278067');
    }
  }
  for (const [x,z,width,...ids] of shop.estantes) {
    box(x,.001,z,width+.25,.005,1.09,'#b9a98d');
    const counter = mostrador && z === shop.caja[1];
    const levels = counter ? 2 : z < -d+1 ? 4 : 3;
    const h = levels*.48+.1;
    box(x,h/2,z-.36,width,h,.07,wood);
    box(x,.085,z,width,.17,.8,dark);
    for(const side of [-1,1]) box(x+side*(width/2-.03),h/2,z,.06,h,.8,wood);
    const span = width/ids.length;
    ids.forEach((id,i) => {
      const u = x-width/2+span*(i+.5);
      for(let l=0;l<levels;l++) {
        const y = .16+.48*l;
        box(u,y,z,span,.065,.8,shop.carton?'#b57942':cream);
        for(let a=.15;a<span-.1;a+=.225) for(const b of [-.15,.16])
          stock(id,u-span/2+a,y+.035,z+b);
        if (shop.carton || products[id][3]==='fruta') box(u,y+.08,z+.38,span-.02,.14,.05,'#d99c53');
      }
      sign(products[id][0],u,h,z+.41,span-.02,.23,dark);
    });
  }
  if (shop.sinCaja) return finish();
  const [x,z,width] = shop.caja;
  box(x,.001,z,width+.25,.005,1.09,'#b9a98d');
  box(x,.49,z,width,.98,.78,mostrador?wood:color);
  box(x,.99,z,width+.04,.09,.82,cream);
  box(x,.17,z+.4,width,.08,.02,sun);
  box(x+.32,1.11,z,.52,.16,.38,dark);
  box(x+.32,1.32,z,.4,.26,.12,dark);
  box(x+.32,1.32,z+.07,.35,.19,.02,'#76d7b3');
  sign('CAJA  01',x,.63,z+.41,1.23,.32,sun,dark);
  if (!mostrador) {
    sign('01   CAJA',x,2.46,z,1.67,.44,sun,dark);
    for(const side of [-1,1]) box(x+.63*side,3.23,z,.02,1.1,.02,dark);
  }
  if(shop.carrito) {
    const [a,b] = shop.carrito;
    for(const side of [-1,1]) {
      for(const end of [-1,1]) {
        round(a+side*.27,.1,b+end*.33,.12,.2,.2,dark);
        box(a+side*.27,.53,b+end*.33,.04,.79,.04,dark);
      }
      for(let l=0;l<5;l++) {
        box(a,.52+l*.09,b+side*.33,.56,.03,.04,dark);
        box(a+side*.27,.52+l*.09,b,.04,.03,.67,dark);
      }
    }
    box(a,.96,b+.33,.62,.085,.09,sun);
  }
  return finish();
}

export function dispose(root) {
  root.removeFromParent();
  root.traverse(m => {
    if (!m.isMesh) return;
    m.material.map?.dispose();
    m.material.dispose();
    m.geometry.dispose();
    if (m.isInstancedMesh) m.dispose();
  });
}
