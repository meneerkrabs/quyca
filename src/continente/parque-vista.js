import { vida } from './parque-vida.js';
import { equipamiento } from './equipamiento.js';
import { arboleda, pradera } from './arboleda.js';
import * as T from 'three';
import { superficie } from './parque.js';

export function vistaParque(a,ctx) {
  const {d,nivel,suelo}=a, [X,Z]=d.origen;
  const grupo=new T.Group();
  ctx.scene.add(grupo);
  function poner(nombre,g,m) {
    const mesh=new T.Mesh(g,m);
    mesh.name=nombre;
    grupo.add(mesh);
    return mesh;
  }
  const visitantes=vida(a,grupo,ctx);
  equipamiento(a,poner);
  const tierra=new T.MeshLambertMaterial({color:0x76944e,side:T.DoubleSide});
  pradera(tierra);
  const lago=d.agua[0][1], isla=d.isla[0][1];
  poner('Prado',superficie(d.borde,[lago],suelo+.025),tierra);
  poner('Isla',superficie(isla,[],suelo+.025),tierra);
  const agua=new T.MeshPhongMaterial({color:0x536f5c,specular:0xabbcb9,shininess:32,side:T.DoubleSide});
  const tiempo={value:0};
  const bosque=arboleda(a,grupo,tiempo);
  agua.onBeforeCompile=s=>{
    s.uniforms.segundos=tiempo;
    s.vertexShader='varying vec2 sitio;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      sitio=position.xz;`);
    s.fragmentShader='uniform float segundos; varying vec2 sitio;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float onda=sin(sitio.x*6.+sin(sitio.y*3.)+segundos)*cos(sitio.y*9.-segundos);
      normal=normalize(normal+vec3(.06*onda,.025*sin(sitio.y*16.+segundos),0.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.61,.67),.65*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.));`);
  };
  poner('Lago',superficie(lago,[isla],nivel),agua);
  const orilla=[];
  for(const anillo of [lago,isla]) for(let i=1;i<anillo.length;i++) {
    const [x,z]=anillo[i-1], [u,v]=anillo[i], h=suelo+.025;
    orilla.push(x,h,z,u,h,v,u,nivel-2,v,x,h,z,u,nivel-2,v,x,nivel-2,z);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(orilla,3));
  g.computeVertexNormals();
  poner('Orilla',g,new T.MeshLambertMaterial({color:0x84694e,side:T.DoubleSide}));
  return {
    actualizar() {
      grupo.position.set(X-ctx.origen.x,0,Z-ctx.origen.z);
      bosque(ctx.player);
      visitantes.actualizar(ctx.dt??0);
      tiempo.value=performance.now()/1000;
    },
    dispose() {
      visitantes.dispose();
      grupo.removeFromParent();
      grupo.traverse(m=>{m.geometry?.dispose();m.material?.dispose();if(m.isInstancedMesh)m.dispose();});
    },
  };
}