import * as T from 'three';

// One UV unit = one bay by one storey. No texture uploads at dusk.
export function facade(night) {
  const mat = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.uniforms.night = night;
    shader.vertexShader = `attribute float surface; varying vec3 bay;
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        bay = vec3(uv,surface);`);
    shader.fragmentShader = `uniform float night; varying vec3 bay;
      ${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>
      float detail = 1.0-smoothstep(90.,220.,length(vViewPosition));
      vec3 paint = diffuseColor.rgb;
      float u = bay.x, v = bay.y;
      float x = abs(fract(u+.5)-.5), y = fract(v);
      vec3 cream = vec3(1.,.96,.83);
      if (bay.z > 4.5) {
        paint *= .93+.15*cos(u*44.)*max(0.,1.-length(vViewPosition)/48.);
      } else if (bay.z > .5) {
        bool wood = bay.z < 2.5;
        bool door = (abs(bay.z-2.)<.1 || bay.z>3.5) && abs(u)<.19 && v<.70;
        if (v<0.) {
          paint = mix(vec3(.31,.27,.23),diffuseColor.rgb,.23);
          paint *= .65+.35*smoothstep(-.07,0.,v);
          if (fract(v*9.)<.05) paint *= .82;
        }
        else {
          if (wood) {
            float seam = abs(fract(18.*y+.5)-.5);
            float aa = clamp(fwidth(v)*10.,.01,.40);
            paint *= .74+.26*smoothstep(.015,.045+aa,seam);
          }
          paint *= .78+.22*smoothstep(0.,.18,v);
          paint *= 1.-.32*smoothstep(.80,.96,y);
          if (y>.966 || (!wood && y<.065)) paint = cream;
          if (door) {
            paint = cream;
            if (x<.155 && y<.66) {
              paint = vec3(.10,.055,.035);
              if (x<.127 && y>.065 && y<.62 && abs(y-.36)>.024) paint = vec3(.22,.105,.046);
              if (length(vec2(u-.113,y-.319))<.015) paint = vec3(1.,.65,.17);
            }
          } else if (abs(y-.5)<.217) {
            if (wood && x>.213 && x<.355) {
              paint = diffuseColor.rgb*.32;
              if (x<.34 && x>.23 && fract(y*32.)>.24) paint *= 1.6;
            }
            if (x<.212) {
              paint = cream;
              if (x<.18 && x>.009 && abs(y-.5)<.183 && abs(y-.55)>.012) {
                paint = vec3(.024,.071,.105)*(.52+1.45*y);
                if (y>.62) paint *= 1.45;
                float lit = step(.28,fract(sin(dot(floor(vec2(u+.5,v)),vec2(34.,13.))+diffuseColor.r*67.)*187.));
                totalEmissiveRadiance += night*lit*detail*vec3(1.,.58,.19);
              }
            }
          } else if (x<.24 && y>.25 && y<.285) paint = cream;
        }
      }
      diffuseColor.rgb = mix(diffuseColor.rgb,paint,detail);`);
  };
  return mat;
}

export function signAtlas(count) {
  const rows = Math.max(1,Math.ceil(count/8));
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = rows*48;
  const g = canvas.getContext('2d'), pos = [], uv = [];
  let i = 0;
  return {
    add(points,names) {
      const x = (i%8)*256, y = Math.floor(i/8)*48;
      g.fillStyle = '#ffefc4'; g.fillRect(x,y,256,48);
      g.fillStyle = ['#106168','#ae4736','#213858'][i%3]; g.fillRect(x+3,y+3,250,42);
      g.fillStyle = '#fff5db'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 27px sans-serif'; g.fillText(names.join(' · '),x+128,y+25,236);
      for (const k of [0,1,2,0,2,3]) {
        pos.push(...points[k]); uv.push((x+(k<2 ? 255 : 1))/canvas.width,1-(y+(k===1 || k===2 ? 1 : 47))/canvas.height);
      }
      i++;
    },
    mesh() {
      const geo = new T.BufferGeometry(), map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      return new T.Mesh(geo,new T.MeshBasicMaterial({ map }));
    },
  };
}