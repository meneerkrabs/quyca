import * as T from 'three';

export const oscuridad = hora => T.MathUtils.smoothstep(Math.abs(hora - 12), 5.4, 6.7);
export function horaPedida(q, normal) {
  const h = Number(q.get('hora'));
  return q.get('hora') && h >= 0 && h < 24 ? h : normal;
}

// Pavimentos por reloj: de día usan el programa sin luces y no pagan por él.
const pavimentos = new WeakMap();
// Compartir los haces con ambos pavimentos sin guardar referencias a los actores.
const campos = new WeakMap();
export function campo(clock) {
  if (!campos.has(clock)) campos.set(clock, {
    haces: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -1e5, 0, 0)) },
    faroles: { value: Array.from({length:12}, () => new T.Vector4()) },
    mojado: { value: 0 },
    ligero: { value: false },
    bajas: { value: new T.Vector4() },
    faseVia: { value: new T.Vector2() },
    conductor: { value: new T.Vector3() },
    nocheVia: { value: 0 },
  });
  return campos.get(clock);
}
export function trafico(ctx, autos) {
  const { haces, nocheVia } = campo(ctx.clock);
  campo(ctx.clock).mojado.value = ctx.weather?.wet ?? 0;
  const antes = nocheVia.value > 0;
  nocheVia.value = oscuridad(ctx.clock.hours);
  if (antes !== nocheVia.value > 0) for (const m of pavimentos.get(ctx.clock) ?? []) m.needsUpdate = true;
  if (!nocheVia.value) return;
  const x = ctx.player.x, z = ctx.player.z, origen = ctx.origen;
  const pose = ctx.drive?.pose ?? ctx.player;
  campo(ctx.clock).ligero.value = ctx.quality==='laag' || ctx.gfx?.level==='basico';
  campo(ctx.clock).conductor.value.set(pose.x-(origen?.x ?? 0),pose.y,pose.z-(origen?.z ?? 0));
  // Al mover el origen flotante, la textura y las tachas siguen en el mismo sitio.
  campo(ctx.clock).faseVia.value.set((origen?.x ?? 0)%512,(origen?.z ?? 0)%512);
  const eje = campo(ctx.clock).bajas.value;
  const u = -Math.sin(pose.yaw), v = -Math.cos(pose.yaw);
  const piso = ctx.drive?.space?.ground;
  const pendiente = piso && pose.mode !== 'voet' ? (piso(pose.x+u,pose.z+v)-piso(pose.x-u,pose.z-v))*.5 : 0;
  eje.set(u,v,pendiente,ctx.player.mode === 'voertuig' ? 1 : 0);
  const cerca = autos.filter(a => a.modelo !== 'bici' && (a.x-x)**2+(a.z-z)**2 < 65**2);
  const d = a => (a.x-x)**2+(a.z-z)**2;
  cerca.sort((a,b) => d(a)-d(b));
  haces.value.forEach((v,i) => {
    const a = cerca[i];
    if (!a) return v.set(0,-1e5,0,0);
    v.set(a.x-(origen?.x ?? 0), a.y ?? ctx.world.height(a.x,a.z), a.z-(origen?.z ?? 0), Math.atan2(a.dx,a.dz));
  });
}

export function iluminar(mat, clock) {
  if (!clock) return; // sin reloj no hay noche
  const previo = mat.onBeforeCompile, clave = mat.customProgramCacheKey();
  const { nocheVia } = campo(clock);
  if (!pavimentos.has(clock)) pavimentos.set(clock,new Set());
  const grupo = pavimentos.get(clock);
  grupo.add(mat);
  mat.addEventListener('dispose',() => grupo.delete(mat));
  mat.customProgramCacheKey = () => clave + (nocheVia.value > 0 ? ':haces' : ':dia');
  mat.onBeforeCompile = (s, gl) => {
    previo.call(mat,s,gl);
    if (!(nocheVia.value > 0)) return;
    Object.assign(s.uniforms,campo(clock));
    s.vertexShader = 'varying vec3 calle;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n calle=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 calle; uniform vec2 faseVia; uniform vec4 bajas, haces[4], faroles[12]; uniform float nocheVia, mojado; uniform bool ligero; uniform vec3 conductor;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', `
      if(nocheVia>0. && length(vViewPosition)<105.) {
        vec2 suelo=mod(calle.xz+faseVia,512.);
        if(diffuseColor.g>diffuseColor.r*1.19 && calle.y>500.) {
          vec2 talud=vec2(suelo.x+suelo.y,calle.y);
          float veta=.5+.24*sin(talud.x*.85+sin(talud.y*1.4))+.17*cos(talud.y*2.2+talud.x*.35);
          float musgo=.55+.32*sin(talud.x*7.+cos(talud.y*7.))+.13*sin(talud.y*28.);
          outgoingLight*=mix(vec3(1.),vec3(.29,.22,.31)*(.5+veta+musgo*.74),nocheVia);
        }
        float asfalto=1.-smoothstep(.035,.088,length(vColor.rgb-vec3(.095,.101,.116)));
        float grano=fract(52.982*fract(dot(floor(suelo*23.),vec2(.06711,.00584))));
        float mancha=sin(suelo.x*1.42+sin(suelo.y*2.1))+cos(suelo.y*1.3+sin(suelo.x*.76));
        mancha+=.6*sin(suelo.x*3.3+suelo.y*2.1)+.4*sin(suelo.y*6.2+suelo.x*4.3);
        float agua=mojado*nocheVia*asfalto;
        float charco=agua*smoothstep(.42,1.32,mancha+grano*.29);
        vec3 ojo=normalize(cameraPosition-calle);
        vec3 reflejo=vec3(-ojo.x,abs(ojo.y),-ojo.z);
        float brillo=agua*(.35+.65*grano)+charco;
        outgoingLight*=1.-.32*agua-.14*charco;
        outgoingLight/=1.+1.7*nocheVia*outgoingLight;
        // Dos ópticas sobre el mismo eje, con corte más alto hacia la berma derecha.
        vec3 paso=calle-conductor;
        float avance=dot(paso.xz,bajas.xy);
        if(bajas.w>0. && avance>1. && avance<79.) {
          float lado=dot(paso.xz,vec2(-bajas.y,bajas.x));
          float ancho=1.32+.31*avance;
          vec2 e=(lado-vec2(-.68,.68)-.035*avance)/ancho;
          vec2 conos=exp(-e*e*1.45);
          float altura=paso.y-avance*bajas.z;
          float corte=.84-.011*avance+.38*smoothstep(0.,3.,lado);
          float haz=dot(conos,vec2(.48,.52))*smoothstep(1.,7.,avance)*(1.-smoothstep(18.,79.,avance));
          haz*=1.-smoothstep(corte-.4,corte+.36,altura);
          haz*=smoothstep(-5.,-1.,altura);
          float verde=smoothstep(.02,.105,diffuseColor.g-diffuseColor.r);
          outgoingLight+=nocheVia*haz*diffuseColor.rgb*vec3(1.34,1.2,.94)*(1.-agua*.24)*(1.-.74*verde);
          // Tachas sobre la pintura vial, sin geometría ni emisión diurna.
          bool blanca=distance(vColor.rgb,vec3(.807,.738,.578))<.009;
          bool amarilla=distance(vColor.rgb,vec3(.905,.578,.100))<.009;
          if(blanca || amarilla) {
            vec2 intervalo=abs(mod(suelo+4.,8.)-4.);
            float tacha=1.-smoothstep(.10,.29,min(intervalo.x,intervalo.y));
            float retorno=(.16+3.2*tacha)*(1.-smoothstep(49.,78.,avance));
            // Reservar contraste para los reflectores aun en el centro del haz.
            outgoingLight*=1.-.52*nocheVia*sqrt(haz);
            outgoingLight+=nocheVia*retorno*sqrt(haz)*diffuseColor.rgb;
          }
        }
        for(int i=0;i<12;i++) {
          if((ligero && i>=6) || faroles[i].w==0.) break;
          vec3 d=calle-faroles[i].xyz;
          float radio=dot(d.xz,d.xz)+d.y*d.y;
          float halo=faroles[i].w*max(0.,1.-radio/310.);
          vec3 luz=normalize(vec3(-d.x,5.9-d.y,-d.z));
          float raya=brillo>0.?pow(max(0.,dot(reflejo,luz)),68.)*brillo:0.;
          outgoingLight+=(nocheVia*halo*halo*diffuseColor.rgb+.36*raya*(1.-smoothstep(12.,48.,length(d))))*vec3(1.22,.68,.29);
        }
        vec2 rayo=calle.xz-conductor.xz;
        float longitud=max(.01,length(rayo));
        rayo/=longitud;
        for(int i=0;i<4;i++) {
          if((ligero && i>=2) || haces[i].y < -90000.) break;
          vec3 delta=calle-haces[i].xyz;
          // Sombra aproximada de la carrocería sobre la calzada, sin otro pase.
          float detras=dot(delta.xz,rayo);
          float lateral=abs(dot(delta.xz,vec2(-rayo.y,rayo.x)));
          float sombra=smoothstep(0.,1.,detras)*(1.-smoothstep(.5,1.45+.08*max(0.,detras),lateral));
          sombra*=1.-smoothstep(3.,16.,abs(detras));
          outgoingLight*=1.-.58*nocheVia*sombra*(1.-smoothstep(.8,2.8,abs(delta.y)));
          vec2 eje=vec2(sin(haces[i].w),cos(haces[i].w));
          float f=dot(delta.xz,eje), lado=dot(delta.xz,vec2(eje.y,-eje.x));
          float haz=smoothstep(1.,3.,f)*(1.-smoothstep(5.,24.,f));
          haz*=1.-smoothstep(.15,1.,abs(lado)/max(1.,1.+.29*f));
          vec3 fuente=vec3(-delta.x,.74-delta.y,-delta.z);
          float destello=(1.-smoothstep(2.,6.,abs(delta.y)))*pow(max(0.,dot(reflejo,normalize(fuente))),145.)*brillo*.52;
          outgoingLight+=destello*(1.-smoothstep(15.,41.,length(fuente)))*(f>0.?vec3(.52,.47,.35):vec3(.41,.013,.003));
          outgoingLight+=nocheVia*haz*(1.-smoothstep(1.,4.,abs(delta.y)))*diffuseColor.rgb*vec3(1.6,1.42,1.1);
        }
      }
      #include <opaque_fragment>`);
  };
}
// Estimación, no un inventario de luminarias. Distancias sobre la polilínea OSM.
export function repartir(vias, edificios, p) {
  const casas = [];
  for (const b of edificios) {
    const [x,z] = b.ring[0];
    if (Math.abs(x-p.x)<210 && Math.abs(z-p.z)<210) casas.push([x,z]);
  }
  const lista = [];
  if (!casas.length) return lista;
  for (const r of vias) {
    if (r.tunnel || r.lit === false || !/^(trunk|primary|secondary|tertiary|residential|living_street)$/.test(r.kind)) continue;
    const paso = /residential|living/.test(r.kind) ? 37 : 29;
    let resto = paso*.42;
    for (let j=1;j<r.line.length;j++) {
      const [a,b]=r.line[j-1], [c,d]=r.line[j], largo=Math.hypot(c-a,d-b);
      for (;resto<largo;resto+=paso) {
        const u=(c-a)/largo, v=(d-b)/largo;
        const x=a+u*resto+v*(r.width/2+.65), z=b+v*resto-u*(r.width/2+.65);
        if ((x-p.x)**2+(z-p.z)**2>150**2) continue;
        let n=0;
        for (const [h,k] of casas) if ((h-x)**2+(k-z)**2<42**2 && ++n>=2) break;
        if (n<2 || lista.some(l=>(x-l.x)**2+(z-l.z)**2<15**2)) continue;
        lista.push({x,z,yaw:Math.atan2(-u,-v)});
      }
      resto-=largo;
    }
  }
  return lista;
}

export function ocupacion(hora) {
  return .16+.53*T.MathUtils.smoothstep(Math.abs((hora+10)%24-12),1,5);
}

export function alumbrado(ctx, lamparas, existentes) {
  const {world,clock,player:p}=ctx, origen=ctx.origen ?? {x:0,z:0};
  const cupo=ctx.quality==='laag'?24:64;
  const lote=existentes ? null : lamparas.batch(Array.from({length:cupo},()=>new T.Matrix4()));
  if (lote) {
    lote.frustumCulled=false;
    lote.visible=false;
    ctx.scene.add(lote);
  }
  let vias, casas, x=Infinity, z=Infinity, ox, oz, lista=[];
  const m=new T.Matrix4(), luces=campo(clock).faroles.value;
  return () => {
    const noche=oscuridad(clock.hours);
    lamparas.night.value=noche;
    if (lote) lote.visible=noche>0;
    if (!noche) return;
    if (vias===world.roads && casas===world.buildings && ox===origen.x && oz===origen.z &&
        (x-p.x)**2+(z-p.z)**2<100) return;
    vias=world.roads; casas=world.buildings; x=p.x; z=p.z; ox=origen.x; oz=origen.z;
    const distancia=a=>(a.x-x)**2+(a.z-z)**2;
    lista=(existentes ? existentes.filter(a=>distancia(a)<150**2) : repartir(vias,casas,p)).sort((a,b)=>distancia(a)-distancia(b));
    luces.forEach(v=>v.set(0,0,0,0));
    if (lote) lote.count=Math.min(cupo,lista.length);
    for (let i=0;i<Math.min(cupo,lista.length);i++) {
      const a=lista[i], y=a.y ?? world.height(a.x,a.z);
      m.makeRotationY(a.yaw).setPosition(a.x-ox,y,a.z-oz);
      lote?.setMatrixAt(i,m);
      luces[i]?.set(a.x-ox+1.3*Math.cos(a.yaw),y,a.z-oz-1.3*Math.sin(a.yaw),1);
    }
    if (lote) lote.instanceMatrix.needsUpdate=true;
  };
}