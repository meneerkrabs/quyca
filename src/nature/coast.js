import * as T from 'three';

function texture(bytes, width, height) {
  const map = new T.DataTexture(bytes,width,height);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// R,G,B: lineaire landkleur. A: getekende afstand tot de kust, in stappen van 2 m.
export function coastline(world) {
  const width = 1536, height = 3584;
  const canvas = new OffscreenCanvas(width,height), g = canvas.getContext('2d');
  g.setTransform(0.25,0,0,0.25,width/2,height/2);
  function paint(ring,color) {
    g.fillStyle = color;
    g.beginPath();
    for (const [x,z] of ring) g.lineTo(x,z);
    g.fill();
  }
  for (const ring of world.land) paint(ring,'white');
  const mask = g.getImageData(0,0,width,height).data;
  const d = new Uint8Array(width*height);
  d.fill(126);
  for (let i=width+1; i<d.length; i++) {
    const j = i*4+3;
    if ((mask[j]>127)!==(mask[j-4]>127) || (mask[j]>127)!==(mask[j-width*4]>127)) d[i]=0;
    else d[i]=Math.min(126,d[i-1]+2,d[i-width]+2,d[i-width-1]+3,d[i-width+1]+3);
  }
  for (let i=d.length-width-2; i>=0; i--) d[i]=Math.min(d[i],d[i+1]+2,d[i+width]+2,d[i+width+1]+3,d[i+width-1]+3);
  g.fillStyle='#426c19';
  g.fillRect(-3072,-7168,6144,14336);
  for (const [match,color] of [[/grass|meadow|park/,'#57901f'],[/farmland|orchard/,'#855b1b'],[/wood|forest|scrub/,'#173e11'],[/wetland/,'#123522'],[/natural=water/,'#083d49'],[/beach|sand/,'#f3d993']]) {
    for (const area of world.areas) if (match.test(area.kind)) paint(area.ring,color);
  }
  const pixels = g.getImageData(0,0,width,height).data;
  for (let i=0; i<d.length; i++) {
    const j = 4*i+3;
    pixels[j] = 128+(mask[j]>127 ? d[i] : -d[i])+Math.round(mask[j]/127.5-1);
  }
  const map = texture(pixels,width,height);
  function distance(x,z) {
    const u = x/4+width/2-0.5, v = z/4+height/2-0.5;
    const i = (Math.floor(v)*width+Math.floor(u))*4+3;
    return (pixels[i]+pixels[i+4]+pixels[i+4*width]+pixels[i+4*width+4])*0.5-256;
  }
  return { map, distance };
}

export async function benthos(world) {
  const img = await createImageBitmap(await (await fetch(world.base+'rif.png')).blob(), {colorSpaceConversion:'none'});
  const {width,height} = img, g = new OffscreenCanvas(width,height).getContext('2d');
  g.drawImage(img,0,0); img.close();
  const data = g.getImageData(0,0,width,height).data;
  const palette = [0x06396e,0x5de7dc,0x087e9a,0x159e85,0x11668b,0x31c5c6,0x358f92].map(n=>new T.Color(n));
  for (let i=0; i<data.length; i+=4) {
    const k = data[i], c = palette[k] ?? palette[0];
    data[i] = c.r*255; data[i+1] = c.g*255; data[i+2] = c.b*255; data[i+3] = k ? 255 : 0;
  }
  return texture(data,width,height);
}

export const noise = `
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
  q += dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float grain(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

// Het DEM stopt boven water. Alleen buiten de kust loopt het zand de zee in.
const beach = (world, coast, x, z) =>
  T.MathUtils.lerp(world.height(x,z),-1.5,T.MathUtils.smoothstep(-coast.distance(x,z),2,12));

// Hoogte van het getekende strand: dezelfde vakken van 8 m en dezelfde driehoeken als landMesh.
export function makeBed(world, coast) {
  const cache = new Map();
  function corner(x,z) {
    const key = x*32768+z;
    if (!cache.has(key)) {
      if (cache.size>4000) cache.clear();
      cache.set(key,beach(world,coast,x,z));
    }
    return cache.get(key);
  }
  return (x,z) => {
    if (Math.abs(coast.distance(x,z))>20) return world.height(x,z);
    const i=Math.floor(x/8)*8, j=Math.floor(z/8)*8, a=(x-i)/8, b=(z-j)/8;
    return a+b<1 ? corner(i,j)*(1-a-b)+corner(i+8,j)*a+corner(i,j+8)*b :
      corner(i+8,j+8)*(a+b-1)+corner(i+8,j)*(1-b)+corner(i,j+8)*(1-a);
  };
}

export function landMesh(world, coast) {
  const pos = [], index = [], vertices = new Map();
  function point(x,z) {
    const key = x*32768+z;
    if (vertices.has(key)) return vertices.get(key);
    const i = pos.length/3, y = beach(world,coast,x,z);
    pos.push(x,y,z); vertices.set(key,i);
    return i;
  }
  for (let x=-2400; x<3072-32; x+=32) for (let z=-6880; z<6720; z+=32) {
    const d = coast.distance(x+16,z+16);
    if (d < -42) continue;
    const step = Math.abs(d)<31 ? 8 : 32;
    for (let a=x; a<x+32; a+=step) for (let b=z; b<z+32; b+=step) {
      if (step===8 && coast.distance(a+4,b+4)<-14) continue;
      const i=point(a,b), j=point(a+step,b), k=point(a,b+step), l=point(a+step,b+step);
      index.push(i,k,j,j,k,l);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  geometry.setIndex(index); geometry.computeVertexNormals();
  const mat = new T.MeshLambertMaterial();
  mat.onBeforeCompile = shader => {
    shader.uniforms.shore = {value:coast.map};
    shader.vertexShader = 'varying vec3 place;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      place=position;`);
    shader.fragmentShader = 'uniform sampler2D shore; varying vec3 place;\n'+noise+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=place.xz;
      float n=grain(p*.13)+.48*grain(p*.7)+.31*grain(p*3.7);
      vec4 habitat=texture2D(shore,(p+vec2(n,grain(p*.18))*3.-1.5)/vec2(6144,14336)+.5);
      float coast=habitat.a*510.-256.;
      float sand=1.-smoothstep(1.,11.,coast+5.*(n-.8));
      vec3 base=mix(habitat.rgb,vec3(.96,.82,.53),sand);
      float furrows=sin(p.x*.97+p.y*2.3)*.08*(1.-smoothstep(55.,160.,length(cameraPosition-place)));
      if (habitat.r>habitat.g && habitat.g<.5) base*=1.+furrows;
      float detail=1.-smoothstep(15.,100.,length(cameraPosition-place));
      float fleck=grain(p*16.)-.5;
      diffuseColor.rgb=base*(.74+.19*grain(p*.028)+.18*n+detail*.28*fleck)*mix(.6,1.,smoothstep(0.,1.15,place.y));`);
  };
  const land = new T.Mesh(geometry,mat);
  land.name = 'land'; land.receiveShadow = true;
  return land;
}
