import * as T from 'three';
import { groundShadows, contact } from '../gfx/contact.js';

// Coordenadas de la rejilla en unidades de 8 m. Un bloque mide 768 m.
const size = 96, stride = 704;
const key = (x,z) => (z+864)*stride+x+304;
const drop = function () { this.array = null; };

export function blocks(distance, height, material, gfx) {
  const ids = new Uint32Array(stride*1712), cells = new Uint8Array(ids.length);
  const pos = [], list = [], keep = new Uint8Array(ids.length);
  let capacity = 0;
  function point(x,z) {
    const k = key(x,z);
    if (!ids[k]) {
      pos.push(x*8,height(x*8,z*8),z*8);
      ids[k] = pos.length/3;
      keep[k] = 1;
    }
  }
  const align = n => Math.floor(n/size)*size;
  for (let z=align(-860); z<840; z+=size) for (let x=align(-300); x<380; x+=size) {
    const keys = [], box = new T.Box3();
    for (let j=Math.max(z,-860);j<Math.min(z+size,840);j+=4) {
      for (let i=Math.max(x,-300);i<Math.min(x+size,380);i+=4) {
        const d = distance(i*8+16,j*8+16);
        if (d < -42) continue;
        const s = Math.abs(d)<31 ? 1 : 4;
        for (let a=i; a<i+4; a+=s) for (let b=j; b<j+4; b+=s) {
          if (s===1 && distance(a*8+4,b*8+4)<-14) continue;
          const k = key(a,b);
          cells[k]=s;
          keys.push(k);
          point(a,b); point(a+s,b); point(a,b+s); point(a+s,b+s);
          box.min.x=Math.min(box.min.x,a*8); box.max.x=Math.max(box.max.x,(a+s)*8);
          box.min.z=Math.min(box.min.z,b*8); box.max.z=Math.max(box.max.z,(b+s)*8);
          const l=k+s, m=k+s*stride, n=m+s;
          box.min.y=Math.min(box.min.y,y(k),y(l),y(m),y(n));
          box.max.y=Math.max(box.max.y,y(k),y(l),y(m),y(n));
          // Dos niveles, hasta cuatro lados con s segmentos por celda.
          capacity+=6*(4*s-2);
        }
      }
    }
    if (keys.length) list.push({keys,box});
  }

  // Cada triángulo grande cubre cuatro pequeños. La diferencia entre planos
  // alcanza sus extremos en los vértices. Reservamos 1 cm por plano, incluso
  // si al coser un lado hay que cambiar la diagonal (error total <= 2 cm).
  function y(k) { return pos[ids[k]*3-2]; }
  function flat(a,b) { return Math.abs((y(a)+y(b))*.5-y((a+b)/2)) <= .01; }
  function merge(k,s) {
    const v = s*stride;
    if (cells[k+s]!==s || cells[k+v]!==s || cells[k+s+v]!==s) return false;
    const b=k+2*s, c=k+2*v, d=c+2*s;
    // No juntar celdas del DEM que ya comparten un borde con la playa.
    if (s===4) for (let j=1;j<8;j++) {
      if (j!==4 && (ids[k+j] || ids[c+j] || ids[k+j*stride] || ids[b+j*stride])) return false;
    }
    return flat(k,b) && flat(k,c) && flat(b,c) && flat(b,d) && flat(c,d);
  }

  const Index = pos.length/3<65535 ? Uint16Array : Uint32Array;
  const index = new Index(capacity);
  let length = 0;
  function face(a,b,c) {
    index[length++]=ids[a]-1;
    index[length++]=ids[b]-1;
    index[length++]=ids[c]-1;
  }
  // Dividir solo el borde que tiene vecinos más finos, sin uniones en T.
  function triangle(a,b,c,u,v) {
    for (let p=a+u; p!==b; p+=u) if (keep[p]) {
      triangle(a,p,c,u,v);
      triangle(p,b,c,u,c-p);
      return;
    }
    for (let p=a+v; p!==c; p+=v) if (keep[p]) {
      face(a,b,p);
      triangle(p,b,c,b-p,v);
      return;
    }
    face(a,b,c);
  }
  function emit(tile) {
    const start = length;
    for (const k of tile.keys) {
      const s = cells[k];
      if (!s) continue;
      const b=k+s, c=k+s*stride, d=c+s;
      triangle(k,c,b,stride,1);
      triangle(d,b,c,-stride,-1);
    }
    return { start, count:length-start };
  }
  for (const tile of list) tile.fine=emit(tile);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',normals(geometry.attributes.position.array,index,length));

  // Conservar todos los puntos del perímetro, cualquiera que sea el nivel vecino.
  keep.fill(0);
  for (const tile of list) for (const k of tile.keys) {
    let s=cells[k];
    if (!s) continue;
    const p=3*ids[k]-3, x=pos[p]/8, z=pos[p+2]/8;
    if (!(x%(2*s) || z%(2*s)) && merge(k,s)) {
      if (!(x%size)) keep[k+s*stride]=1;
      if (!((x+2*s)%size)) keep[k+s*stride+2*s]=1;
      if (!(z%size)) keep[k+s]=1;
      if (!((z+2*s)%size)) keep[k+2*s*stride+s]=1;
      cells[k+s]=cells[k+s*stride]=cells[k+s+s*stride]=0;
      cells[k]=s*=2;
    }
    keep[k]=keep[k+s]=keep[k+s*stride]=keep[k+s*stride+s]=1;
  }
  for (const tile of list) {
    tile.coarse=emit(tile);
    delete tile.keys;
  }
  geometry.setIndex(new T.BufferAttribute(index.subarray(0,length),1));
  for (const attr of [...Object.values(geometry.attributes),geometry.index]) attr.onUpload(drop);
  return terrainLOD(list,geometry,material,gfx);
}

// Three llama a LOD.update con la cámara definitiva, después de conducir o
// navegar. Los intervalos consecutivos comparten una sola llamada WebGL.
function terrainLOD(list,geometry,material,gfx) {
  groundShadows(material, contact(gfx, false));
  const land = new T.LOD(), frustum = new T.Frustum(), matrix = new T.Matrix4();
  land.name = 'land';
  function batch() {
    const g = new T.BufferGeometry();
    // Marcar la geometría, no el objeto: al cargar edificios main.js vuelve
    // a calcular las esferas cuando las copias de CPU ya pueden ser nulas.
    g.userData.static=true;
    g.attributes=geometry.attributes;
    g.setIndex(geometry.index);
    g.boundingSphere=new T.Sphere(new T.Vector3(),9000);
    const mesh = new T.Mesh(g,material);
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    land.add(mesh);
    return mesh;
  }
  land.update = camera => {
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth);
    let used=0;
    for (const tile of list) {
      tile.near=tile.box.distanceToPoint(camera.position)<(tile.near ? 1200 : 1000)*gfx.view;
      tile.visible=frustum.intersectsBox(tile.box);
    }
    for (const near of [true,false]) {
      let last;
      for (const tile of list) {
        if (!tile.visible || tile.near!==near) continue;
        const {start,count}=near ? tile.fine : tile.coarse;
        if (last && last.start+last.count===start) last.count+=count;
        else {
          const mesh=land.children[used++] || batch();
          mesh.visible=true;
          mesh.geometry.setDrawRange(start,count);
          last=mesh.geometry.drawRange;
        }
      }
    }
    for (;used<land.children.length;used++) land.children[used].visible=false;
  };
  return land;
}
// Acumular el producto vectorial sin crear objetos por cara. Un solo campo
// de normales ponderado por área, calculado sobre el nivel fino completo.
function normals(p,index,length) {
  const n = new Float32Array(p.length);
  for (let i=0;i<length;i+=3) {
    const a=index[i]*3, b=index[i+1]*3, c=index[i+2]*3;
    const u=p[b]-p[a], v=p[b+1]-p[a+1], w=p[b+2]-p[a+2];
    const r=p[c]-p[a], s=p[c+1]-p[a+1], t=p[c+2]-p[a+2];
    const x=v*t-w*s, y=w*r-u*t, z=u*s-v*r;
    n[a]+=x; n[a+1]+=y; n[a+2]+=z;
    n[b]+=x; n[b+1]+=y; n[b+2]+=z;
    n[c]+=x; n[c+1]+=y; n[c+2]+=z;
  }
  for (let i=0;i<n.length;i+=3) {
    const x=n[i], y=n[i+1], z=n[i+2], inv=1/Math.sqrt(x*x+y*y+z*z);
    n[i]=x*inv; n[i+1]=y*inv; n[i+2]=z*inv;
  }
  return new T.BufferAttribute(n,3);
}
