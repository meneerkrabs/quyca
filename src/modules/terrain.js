import * as T from 'three';
import { coastline, benthos, landMesh, makeBed, noise } from '../nature/coast.js';

// Een fijn net rond de kijker, met naar buiten toe steeds grotere vakken.
// Ook de boot gebruikt de echte driehoeken, niet een tweede sinusbenadering.
function waves(ctx) {
  const half = ctx.quality === 'hoog' ? 72 : 44, n = 2*half+1;
  const g = new T.PlaneGeometry(1,1,n-1,n-1), pos = g.attributes.position;
  const xs = new Float32Array(n), zs = new Float32Array(n);
  const offsets = Array.from(xs, (_,i) => {
    const t = (i-half)/half;
    return t*65 + t**5*310 + t**17*24000;
  });
  function update(time) {
    const {camera,weather} = ctx;
    const strength = Math.min(0.32,0.055+weather.wind*0.015);
    for (let i=0;i<n;i++) {
      xs[i] = offsets[i]+Math.round(camera.position.x);
      zs[i] = offsets[i]+Math.round(camera.position.z);
    }
    for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
      const x=xs[i], z=zs[j];
      const amp = strength*(1-T.MathUtils.smoothstep(Math.max(Math.abs(offsets[i]),Math.abs(offsets[j])),55,240));
      const y=amp*(Math.sin(x*.38+z*.13+time*1.55)+.42*Math.cos(z*.62-x*.24-time*2.2));
      pos.setXYZ(j*n+i,x,y,z);
    }
    pos.needsUpdate = true;
  }
  function at(a,v) {
    let i=0, j=n-1;
    while (j-i>1) { const mid=(i+j)>>1; if (a[mid]<=v) i=mid; else j=mid; }
    return i;
  }
  function height(x,z) {
    const i=at(xs,x), j=at(zs,z), k=i+n*j;
    const a=(x-xs[i])/(xs[i+1]-xs[i]), b=(z-zs[j])/(zs[j+1]-zs[j]);
    return a+b<1 ? pos.getY(k)*(1-a-b)+pos.getY(k+1)*a+pos.getY(k+n)*b :
      pos.getY(k+n+1)*(a+b-1)+pos.getY(k+1)*(1-b)+pos.getY(k+n)*(1-a);
  }
  return {g,update,height};
}

export async function create(ctx) {
  const {world,scene} = ctx;
  const reef = await benthos(world), coast = coastline(world);
  const land = landMesh(world,coast,ctx.gfx), wave = waves(ctx);
  const floor = new T.Mesh(new T.PlaneGeometry(50000,50000).rotateX(-Math.PI/2),
    new T.MeshLambertMaterial({color:0xcbb889}));
  floor.position.y = -3;
  floor.name = 'zeebodem';
  const time = {value:0}, sunlight = {value:new T.Vector3()}, shine = {value:1};
  const mat = new T.MeshLambertMaterial({transparent:true,side:T.DoubleSide,depthWrite:false});
  mat.forceSinglePass = true;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{reef:{value:reef},shore:{value:coast.map},time,sunlight,shine});
    shader.vertexShader = 'varying vec3 place;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      place=position;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      objectNormal=vec3(0.,1.,0.);`);
    shader.fragmentShader = `uniform sampler2D reef,shore; uniform float time,shine;
      uniform vec3 sunlight; varying vec3 place;`+noise+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 p=place.xz;
      vec3 eye=normalize(cameraPosition-place);
      float tile=grain(.048*p)+.45*grain(.21*p);
      vec4 bed=texture2D(reef,(p+vec2(tile,grain(p*.09))*11.-5.)/24000.+.5,1.2);
      float d=max(0.,256.-510.*texture2D(shore,p/vec2(6144,14336)+.5).a);
      float deep=smoothstep(0.,220.,d);
      vec3 seaColor=mix(vec3(.09,.75,.64),bed.rgb,smoothstep(0.,48.,d)*(.65+.35*bed.a));
      seaColor=mix(seaColor,bed.rgb,deep);
      float swell=grain(p*.65+time*vec2(.32,.07))+.45*grain(p*2.4-time*.27);
      float wave=sin(d*1.19+time*2.8+tile*3.);
      float foam=(1.-smoothstep(4.,22.,d))*smoothstep(1.45,2.,wave+swell);
      float edge=1.-smoothstep(6.,13.,d+2.*wave+tile);
      float grazing=pow(1.-abs(eye.y),4.);
      diffuseColor.rgb=mix(seaColor*(.78+tile*.2+swell*.13),vec3(.38,.69,.86),grazing*.72);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),max(foam,edge*.63));
      diffuseColor.a=min(1.,mix(.47,.99,smoothstep(4.,48.,d))+.4*foam+.38*grazing);
      if(!gl_FrontFacing) diffuseColor.a=.48;
    `).replace('#include <opaque_fragment>',`
      vec3 N=normalize(vec3((swell-.72)*.36,1.,(grain(p*.93+time*.42)-.5)*.32));
      float spec=pow(max(0.,dot(reflect(-sunlight,N),vec3(eye.x,abs(eye.y),eye.z))),140.);
      outgoingLight+=vec3(1.,.92,.74)*shine*(spec*2.+.36*smoothstep(1.27,1.43,swell));
      #include <opaque_fragment>`);
  };
  const sea = new T.Mesh(wave.g,mat);
  sea.name = 'zee'; sea.frustumCulled = false;
  scene.add(land,floor,sea);
  ctx.sea = {height:wave.height,bed:makeBed(world,coast),floor,sunlight,shine};
  function update(dt) { time.value+=dt; wave.update(time.value); }
  update(0);
  return {land,sea,floor,seaHeight:wave.height,update};
}
