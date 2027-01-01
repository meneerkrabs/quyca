import * as T from 'three';

export function pavement() {
  const mat = new T.MeshLambertMaterial({ side:T.DoubleSide, vertexColors:true });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = `attribute vec4 strip; varying vec4 lane; varying vec2 ground;
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        lane = strip; ground = position.xz;`);
    shader.fragmentShader = `varying vec4 lane; varying vec2 ground;
      ${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>
        float x = abs(lane.x), s = lane.y, edge = lane.w-x;
        vec3 paint = diffuseColor.rgb;
        float dist = length(vViewPosition);
        float grit = fract(52.982*fract(dot(floor(ground*19.),vec2(.06711,.00584))));
        float fade = 1.-smoothstep(20.,90.,dist);
        if (lane.w>20.) {
          if (abs(edge-.65)<.14 || (x<.28 && mod(s,48.)<28.) ||
              (lane.z>9. && lane.z<34. && x>2. && x<19. && mod(x,3.)<1.65)) paint = vec3(.92);
        } else if (lane.w>3. && lane.w<5. && lane.z>5.5) {
          if (abs(edge-.26)<.075) paint = vec3(.91,.88,.76);
          if (x<.084 && mod(s,8.)<4.5) paint = vec3(1.,.66,.067);
          paint *= .895+.105*smoothstep(.0,.37,abs(abs(x-lane.w*.5)-.78));
        } else if (lane.w<0.) {
          if (mod(s,1.2)<.027) paint *= .63;
          if (x+lane.w<.16) paint = vec3(.8,.76,.66);
        }
        diffuseColor.rgb = paint*(1.+(grit-.5)*.21*fade);`);
  };
  return mat;
}

// A single instanced draw per district. Only the luminaire emits.
export function lighting() {
  const geo = new T.BoxGeometry(1,1,1), mat = new T.MeshLambertMaterial({ color:0x505962 });
  const night = { value:0 };
  mat.onBeforeCompile = shader => {
    shader.uniforms.night = night;
    shader.vertexShader = `attribute float bulb; varying float lit;
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        lit = bulb;`);
    shader.fragmentShader = `uniform float night; varying float lit;
      ${shader.fragmentShader}`.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance += lit*(.22+night*2.)*vec3(1.,.72,.35);`);
  };
  const pos = [], indices = [], bulbs = [];
  for (const [x,y,w,h,d,light] of [[0,3,.13,6,.13,0],[.68,6,1.5,.11,.15,0],[1.3,5.88,.78,.15,.38,1]]) {
    const start = pos.length/3, attr = geo.attributes.position;
    for (let i=0;i<attr.count;i++) {
      pos.push(x+w*attr.getX(i),y+h*attr.getY(i),d*attr.getZ(i)); bulbs.push(light);
    }
    for (const i of geo.index.array) indices.push(i+start);
  }
  const shape = new T.BufferGeometry();
  shape.setIndex(indices); shape.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  shape.setAttribute('bulb',new T.Uint8BufferAttribute(bulbs,1)); shape.computeVertexNormals();
  return { night, batch(matrices) {
    const mesh = new T.InstancedMesh(shape,mat,matrices.length);
    mesh.castShadow = mesh.receiveShadow = true;
    matrices.forEach((m,i) => mesh.setMatrixAt(i,m));
    return mesh;
  } };
}