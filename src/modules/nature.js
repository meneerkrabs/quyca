import * as T from 'three';
import { climate, solar } from '../nature/climate.js';
import { forest, randomSource } from '../nature/forest.js';
import { noise } from '../nature/coast.js';

export function skyDome(uniforms, fondo) {
  uniforms.fondo = { value: fondo ?? uniforms.horizon.value };
  uniforms.mezcla = { value: 1 };
  const mat = new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, depthTest:false, uniforms,
    vertexShader:`varying vec3 ray;
      void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 ray;
      uniform vec3 sunDir,horizon,breeze,fondo;
      uniform float mezcla;
      uniform float light,cloud,rain,flash;
      ${noise}
      void main(){
        vec3 v=normalize(ray);
        float h=max(.0,v.y);
        float s=dot(v,sunDir);
        float dusk=1.-smoothstep(.0,.29,abs(sunDir.y));
        vec3 top=mix(vec3(.002,.005,.022),vec3(.035,.305,.74),light);
        vec3 c=mix(horizon,top,pow(h,.46));
        c+=vec3(1.,.27,.045)*dusk*pow(max(0.,s),6.)*.88;
        c+=vec3(1.,.77,.42)*(pow(max(0.,s),150.)*.59+3.*smoothstep(.99992,.99996,s));
        vec2 stars=v.xz/(1.+h)*355.;
        float star=smoothstep(.988,1.,hash(floor(stars)))*(1.-smoothstep(.025,.21,length(fract(stars)-.5)));
        c+=(1.-light)*(vec3(star)+vec3(.76,.84,1.)*(smoothstep(.99982,.99987,-s)+.17*pow(max(0.,-s),170.)));
        vec2 p=v.xz/(.12+h)*2.1-breeze.xy*breeze.z*.002;
        float f=.53*grain(p)+.26*grain(p*2.4)+.14*grain(p*5.2)+.07*grain(p*13.);
        float cover=smoothstep(.75-cloud*.59,.96-cloud*.59,f);
        vec3 clouds=mix(vec3(.009,.014,.036),vec3(.99,.98,.96)-.44*f,light);
        clouds+=dusk*vec3(.65,.22,.065)*max(0.,s);
        clouds*=1.-.68*rain;
        c=mix(c,clouds,cover*.96);
        c=mix(horizon,c,smoothstep(-.03,.085,h));
        gl_FragColor=vec4(mix(fondo,c+flash,mezcla),1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(10000,24,12),mat);
  dome.renderOrder=-100;
  return dome;
}

export function drops(breeze, high, ctx) {
  const haz = {value:new T.Vector4()};
  const random = randomSource(), vertices = [];
  for (let i=0;i<(high?4200:1650);i++) {
    const x=random()*40, y=random()*24, z=random()*40;
    vertices.push(x,y,z,x,y,z);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const mat = new T.LineBasicMaterial({color:0xc9ebff,transparent:true,opacity:0.31,depthWrite:false});
  mat.onBeforeCompile = shader => {
    shader.uniforms.breeze = breeze;
    shader.uniforms.haz = haz;
    shader.fragmentShader = 'varying float gota;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=gota;');
    shader.vertexShader = 'uniform vec3 breeze; uniform vec4 haz; varying float gota;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 velocity=vec3(breeze.x*.56,-17.,breeze.y*.56);
      vec3 transformed=mod(position+velocity*breeze.z-cameraPosition,vec3(40,24,40))-vec3(20,12,20);
      vec2 r=transformed.xz+cameraPosition.xz-haz.xy;
      float frente=dot(r,haz.zw);
      float cono=1.-smoothstep(1.,1.5+.34*max(0.,frente),abs(dot(r,vec2(haz.w,-haz.z))));
      gota=mix(1.,.45+1.75*cono*smoothstep(1.,4.,frente),length(haz.zw));
      if(gl_VertexID%2==1) transformed+=velocity*.033;`);
  };
  const lines = new T.LineSegments(g,mat);
  lines.onBeforeRender=()=>{
    const p=ctx.drive?.pose ?? ctx.player;
    const n=p.mode==='voet'?0:T.MathUtils.smoothstep(Math.abs(ctx.clock.hours-12),5.4,6.7);
    haz.value.set(p.x-(ctx.origen?.x??0),p.z-(ctx.origen?.z??0),-n*Math.sin(p.yaw),-n*Math.cos(p.yaw));
  };
  lines.frustumCulled=false; lines.renderOrder=5;
  return lines;
}

export function create(ctx) {
  const {scene, camera, player, renderer, weather, clock, sea} = ctx;
  const high = ctx.quality === 'hoog';
  const control = climate(ctx), breeze = {value:new T.Vector3()}, trees = forest(ctx,breeze);
  const sun = new T.DirectionalLight(), sky = new T.HemisphereLight(0xfffaff,0xa8b1ae);
  const fog = new T.FogExp2(0xffffff,0.00025), background = new T.Color();
  const uniforms = { sunDir:{value:new T.Vector3()}, horizon:{value:background}, breeze,
    light:{value:1}, cloud:{value:0}, rain:{value:0}, flash:{value:0} };
  const dome = skyDome(uniforms), rain = drops(breeze,high,ctx);
  scene.add(sun,sun.target,sky,dome,rain);
  // La cámara ortográfica sigue al jugador, no la rotación de la vista.
  const span = 80, resolution = 2048, texel = span / resolution;
  const right = new T.Vector3(), up = new T.Vector3();
  const axes = [right, up];
  const shadow = sun.shadow;
  Object.assign(shadow.camera, { left:-span/2, right:span/2, top:span/2, bottom:-span/2, near:1, far:260 });
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(resolution, resolution);
  shadow.normalBias = .065;
  shadow.bias = -.00006;
  shadow.radius = .8;
  let shadows, seconds = 0;
  function setShadows(enabled) {
    shadows = high && enabled;
    if (renderer) renderer.shadowMap.enabled = shadows;
    if (!shadows) sun.castShadow = false;
  }
  setShadows(ctx.gfx?.shadows ?? high);
  function aim(v) {
    const center = sun.target.position.set(player.x, player.y, player.z);
    if (sun.castShadow) {
      right.crossVectors(shadow.camera.up, v).normalize();
      up.crossVectors(v, right);
      for (const axis of axes) {
        const d = center.dot(axis);
        center.addScaledVector(axis, Math.round(d / texel) * texel - d);
      }
    }
    sun.position.copy(center).addScaledVector(v, v.y > 0 ? 130 : -130);
  }
  const quieto = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const color = new T.Color();
  function update(dt) {
    control.update(dt);
    seconds+=dt;
    const {cloud,wind,windDir,fog:mist,rain:amount,storm} = weather;
    const dir=windDir*Math.PI/180;
    breeze.value.set(-Math.sin(dir)*wind,Math.cos(dir)*wind,seconds);
    trees.update();
    const v=uniforms.sunDir.value.copy(solar(clock.day,clock.hours));
    const day=T.MathUtils.smoothstep(v.y,-.14,.13), direct=T.MathUtils.smoothstep(v.y,-.016,.18);
    const dusk=1-T.MathUtils.smoothstep(Math.abs(v.y),.01,.29);
    const pulse=seconds%17.3;
    const flash=!quieto && storm && (pulse<.09 || pulse>.22 && pulse<.29) ? .54 : 0;
    const beam=direct*(1-cloud*.88);
    if (sea) { sea.sunlight.value.copy(v); sea.shine.value=beam; }
    const above=!(player.underwater>0);
    // Conservar las luces en el programa, sin iluminar ni actualizar el mapa al bucear.
    dome.visible=above;
    shadow.autoUpdate=above;
    if (!above) sun.intensity=sky.intensity=0;
    rain.visible=!quieto && above && amount>.01;
    if (!above) return;
    scene.fog=fog; scene.background=background;
    background.set(0x101d37).lerp(color.set(0xbce9fa),day).lerp(color.set(0xfa9467),dusk*.74);
    background.lerp(color.set(0xb5c6d0).multiplyScalar(.025+day*(1-.64*amount)),Math.min(1,cloud*.77+mist));
    fog.color.copy(background);
    fog.density=.00017+.00019*cloud+.0026*amount+.007*mist;
    uniforms.light.value=day;
    uniforms.cloud.value=cloud;
    uniforms.rain.value=amount;
    uniforms.flash.value=flash;
    dome.position.copy(camera.position);
    rain.position.copy(camera.position);
    rain.geometry.setDrawRange(0,2*Math.floor(amount*rain.geometry.attributes.position.count/2));
    const warm = 1-T.MathUtils.smoothstep(v.y,.04,.52);
    sky.color.set(0x829fea).lerp(color.set(0xd4e6ff),day);
    sky.groundColor.set(0x998583).lerp(color.set(0xbcb5af),day);
    sky.intensity=.34+day*(1.09+.59*cloud-.54*amount)+flash*5;
    sun.color.set(0xfff3d9).lerp(color.set(0xff8942),warm);
    if (v.y<0) sun.color.set(0x85baff);
    sun.intensity=v.y<0 ? .27*(1-day) : 3.12*beam;
    sun.castShadow=shadows && beam>.15;
    shadow.intensity=T.MathUtils.smoothstep(beam,.15,.55);
    aim(v);
  }
  update(0);
  return {update,setTime:control.setTime,setWeather:control.setWeather,setShadows,trunks:trees.trunks,seaHeight:sea?.height};
}