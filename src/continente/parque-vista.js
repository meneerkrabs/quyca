import { panorama } from './horizonte.js';
import { vida } from './parque-vida.js';
import { equipamiento } from './equipamiento.js';
import { arboleda, pradera, sotobosque } from './arboleda.js';
import * as T from 'three';
import { superficie } from './parque.js';

export function vistaParque(a, ctx) {
  const { d, nivel, suelo } = a,
    [X, Z] = d.origen;
  const grupo = new T.Group();
  ctx.scene.add(grupo);
  function poner(nombre, g, m) {
    const mesh = new T.Mesh(g, m);
    mesh.name = nombre;
    grupo.add(mesh);
    return mesh;
  }
  const perfil=new T.DataTexture(new Uint8Array(4096),1024,1);
  perfil.magFilter=T.LinearFilter;
  perfil.needsUpdate=true;
  let relieve;
  const cielo = poner(
    'Cielo de la sabana',
    new T.SphereGeometry(1, 24, 12),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { perfil:{value:perfil}, hora: { value: ctx.clock?.hours ?? 12 } },
      vertexShader: `varying vec3 rumbo;
      void main(){rumbo=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;
      #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position.z=0.;
      #endif
      }`,
      fragmentShader: `uniform sampler2D perfil;varying vec3 rumbo;uniform float hora;
      float azar(vec2 p){return fract(sin(dot(p,vec2(45.18,56.32)))*4215.53);}
      float niebla(vec2 p){vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(rumbo);float h=max(0.,d.y);
        vec2 p=d.xz/(h+.115);float n=niebla(p)*.57+niebla(p*3.)*.29+niebla(p*9.)*.14;
        vec3 luz=hora<9.?vec3(.96,.81,.66):vec3(.71,.82,.9);
        vec3 c=mix(luz,vec3(.18,.41,.68),smoothstep(0.,.52,h));
        gl_FragColor=vec4(mix(c,vec3(.88,.9,.94),smoothstep(.46,.76,n)*smoothstep(0.,.13,h)),1.);
        if(d.x>0. && h<.17){
          float rumboEste=atan(d.z,d.x)/3.14159265+.5;
          vec3 cerros=texture2D(perfil,vec2(rumboEste,.5)).rgb*(255./1600.);
          float altura=d.y/max(.01,length(d.xz));
          float surco=niebla(vec2(rumboEste*190.,h*58.))*.045;
          if(altura<cerros.r)gl_FragColor.rgb=vec3(.26,.34,.426)+surco;
          if(altura<cerros.g)gl_FragColor.rgb=vec3(.201,.28,.319)+surco;
          float torre=azar(vec2(floor(rumboEste*370.),1.));
          if(altura<cerros.b+pow(torre,6.)*.011)gl_FragColor.rgb=mix(vec3(.24,.256,.24),vec3(.48,.415,.366),torre);
        }
        #include <colorspace_fragment>
      }`,
    }),
  );
  cielo.frustumCulled = false;
  cielo.renderOrder = 5;
  const visitantes = vida(a, grupo, ctx);
  equipamiento(a, poner);
  const tierra = new T.MeshLambertMaterial({ color: 0x76944e, side: T.DoubleSide });
  pradera(tierra);
  const lago = d.agua[0][1],
    isla = d.isla[0][1];
  poner('Prado', superficie(d.borde, [lago], suelo + 0.025), tierra);
  poner('Isla', superficie(isla, [], suelo + 0.025), tierra);
  const agua = new T.MeshPhongMaterial({
    color: 0x536f5c,
    specular: 0xabbcb9,
    shininess: 32,
    side: T.DoubleSide,
  });
  const tiempo = { value: 0 };
  const hierba=sotobosque(a,grupo);
  const bosque = arboleda(a, grupo, tiempo);
  agua.onBeforeCompile = (s) => {
    s.uniforms.segundos = tiempo;
    s.vertexShader =
      'varying vec2 sitio;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      sitio=position.xz;`,
      );
    s.fragmentShader =
      'uniform float segundos; varying vec2 sitio;\n' +
      s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
      float onda=sin(sitio.x*6.+sin(sitio.y*3.)+segundos)*cos(sitio.y*9.-segundos);
      normal=normalize(normal+vec3(.06*onda,.025*sin(sitio.y*16.+segundos),0.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.61,.67),.65*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.));`,
      );
  };
  poner('Lago', superficie(lago, [isla], nivel), agua);
  const orilla = [];
  for (const anillo of [lago, isla])
    for (let i = 1; i < anillo.length; i++) {
      const [x, z] = anillo[i - 1],
        [u, v] = anillo[i],
        h = suelo + 0.025;
      orilla.push(x, h, z, u, h, v, u, nivel - 2, v, x, h, z, u, nivel - 2, v, x, nivel - 2, z);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(orilla, 3));
  g.computeVertexNormals();
  poner('Orilla', g, new T.MeshLambertMaterial({ color: 0x84694e, side: T.DoubleSide }));
  const buffers = new Set();
  grupo.traverse((m) => {
    if (!m.geometry) return;
    for (const b of [
      m.geometry.index,
      ...Object.values(m.geometry.attributes),
      m.instanceMatrix,
      m.instanceColor,
    ])
      if (b) buffers.add(b.array.buffer);
  });
  return {
    bytes: [...buffers].reduce((n, b) => n + b.byteLength, 0),
    actualizar() {
      const t=ctx.world?.tiles.get('-741_46')?.relieve;
      if(t && relieve!==t){
        relieve=t;
        perfil.image.data=panorama((x,z)=>x<t.X0+11058.59&&z>t.Z0&&z<t.Z0+11119.51?t.height(x,z):NaN,X,Z,suelo);
        perfil.needsUpdate=true;
      }
      cielo.material.uniforms.hora.value=ctx.clock?.hours??12;
      grupo.position.set(X - ctx.origen.x, 0, Z - ctx.origen.z);
      bosque(ctx.player);
      hierba(ctx.player);
      visitantes.actualizar(ctx.dt ?? 0);
      tiempo.value += ctx.dt ?? 0;
    },
    dispose() {
      perfil.dispose();
      visitantes.dispose();
      grupo.removeFromParent();
      grupo.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
        if (m.isInstancedMesh) m.dispose();
      });
    },
  };
}
