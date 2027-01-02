import * as T from 'three';

// One UV unit = one bay by one storey. No texture uploads at dusk.
export function facade(night, casas = {value:.55}) {
  const mat = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.uniforms.night = night;
    shader.uniforms.casas = casas;
    shader.vertexShader = `attribute float surface; varying vec3 bay; flat out vec2 esquina;
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        bay = vec3(uv,surface);
        // Las dos caras del paño terminan en la misma arista vertical.
        // Posición del bloque, independiente de la cámara y del origen móvil.
        esquina = floor(position.xz*8.);`);
    shader.fragmentShader = `uniform float night, casas; varying vec3 bay; flat in vec2 esquina;
      float raya(float a,float ancho,float px){
        float f=max(.001,px*.55);
        return (1.-smoothstep(ancho-f,ancho+f,abs(fract(a+.5)-.5)))*(1.-smoothstep(.28,.65,px));
      }
      ${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>
      float detail = 1.0-smoothstep(90.,220.,length(vViewPosition));
      vec3 paint = diffuseColor.rgb;
      float u = bay.x, v = bay.y;
      float x = abs(fract(u+.5)-.5), y = fract(v);
      float semilla = fract(dot(diffuseColor.rgb,vec3(41.3,56.7,89.1))+bay.z*.173+dot(esquina,vec2(.167,.719)));
      float azar = fract(sin(dot(floor(vec2(u+.5,v)),vec2(34.,13.))+semilla*67.)*187.);
      float lit = 1.-smoothstep(casas-.09,casas+.09,azar);
      vec3 cream = vec3(1.,.96,.83);
      float code = floor(bay.z+.5), baseType = mod(code,8.);
      float patron = mod(floor(code/8.),4.);
      float cerca = 1.-smoothstep(26.,55.,length(vViewPosition));
      vec2 pixel = fwidth(bay.xy);
      if (code==8.) {
        // Un paño por tramo. Reducir la altura aparente a distancia y
        // conservar el zócalo, idéntico en los dos niveles de detalle.
        float visible = 1.-smoothstep(55.,76.,length(vViewPosition));
        if (v>=visible || (v<visible*.9 && raya(u,.067,pixel.x)*cerca<.42)) discard;
      } else if (code==16.) {
        float marco = min(min(u,1.-u)*.6,min(v,1.-v));
        if (marco>.05) paint *= 1.22-.72*cerca*raya(v*12.,.14,pixel.y*12.);
        else paint *= .7;
      } else if (baseType == 5.) {
        float lamina = floor(u*1.12);
        float tono = fract(sin(lamina*71.+3.)*241.);
        float oxido = smoothstep(.68,.94,tono)*smoothstep(.55,.98,1.-v+.09*sin(31.*u)+.07*sin(54.*u));
        paint = mix(paint*(.79+.35*tono),vec3(.41,.12,.048),oxido*.76);
        paint *= 1.+cerca*.23*cos(u*44.)*(1.-smoothstep(.03,.09,pixel.x))-.25*raya(u*1.12,.018,pixel.x*1.12);
      } else if(baseType>=6.) {
        vec2 escala = baseType==6. ? vec2(2.5,5.) : vec2(3.8,10.);
        vec2 b = bay.xy*escala, px = pixel*escala;
        b.x += .5*mod(floor(b.y),2.);
        float junta = max(raya(b.x,.021,px.x),raya(b.y,.038,px.y));
        float tono = fract(sin(dot(floor(b),vec2(17.,43.)))*122.);
        paint *= .94+cerca*(tono-.5)*.28;
        paint = mix(paint,baseType==6.?vec3(.14):vec3(.53,.44,.35),junta*cerca*.85);
      } else if (baseType > .5) {
        bool wood = baseType < 2.5;
        bool entrada = (baseType==2. || baseType==4.) && abs(u)<.5 && v<1.;
        bool door = entrada && abs(u)<.19 && v<.70;
        if (!entrada && patron==2.) x*=.82;
        if (!entrada && patron==1.) x*=1.13;
        float reja = 0.;
        if (patron>0. && cerca>0.) {
          float a = u*19., b = v*13.;
          float bar = raya(a,.065,pixel.x*19.);
          if(patron==2.) bar = max(bar,raya(b,.048,pixel.y*13.));
          if(patron==3.) {
            float px = dot(pixel,vec2(11.,8.));
            bar = max(raya(11.*u+8.*v,.053,px),raya(11.*u-8.*v,.053,px));
          }
          reja = cerca*max(bar,raya(v*4.,.021,pixel.y*4.));
        }
        if (v<0.) {
          paint = mix(vec3(.31,.27,.23),diffuseColor.rgb,.23);
          paint *= .65+.35*smoothstep(-.07,0.,v);
          if (fract(v*9.)<.05) paint *= .82;
        }
        else {
          if (wood) {
            float seam = abs(fract(18.*y+.5)-.5);
            float aa = clamp(pixel.y*10.,.01,.40);
            paint *= .74+.26*smoothstep(.015,.045+aa,seam);
          }
          if(code>=128. && v>=1.) {
            vec2 m = vec2(u*8.+.5*mod(floor(v*16.),2.),v*16.);
            float junta = max(raya(m.x,.022,pixel.x*8.),raya(m.y,.04,pixel.y*16.));
            paint = vec3(.36,.35,.33)*(1.-.45*junta*cerca);
          }
          paint *= .78+.22*smoothstep(0.,.18,v);
          paint *= 1.-.32*smoothstep(.80,.96,y);
          if (y>.966 || (!wood && y<.065)) paint = cream;
          if (mod(floor(code/32.),2.)==1. && v<.29) {
            float junta=max(raya(u*12.,.03,pixel.x*12.),raya(v*14.,.03,pixel.y*14.));
            paint = mix(vec3(.047,.26,.28),cream,junta*cerca*.73);
          }
          if (mod(code,128.)>=64. && abs(u)<.42 && v<.68) {
            paint = vec3(.13,.18,.19);
            if(abs(u)<.37 && v>.12 && v<.59)
              totalEmissiveRadiance += night*lit*detail*vec3(.75,.55,.32);
            if(abs(u)<.39 && v<.65) paint = vec3(.45,.51,.51)*(.96-.42*cerca*raya(v*32.,.15,pixel.y*32.));
          } else if (door) {
            paint = cream;
            if (x<.155 && y<.66) {
              paint = vec3(.10,.055,.035);
              if (x<.127 && y>.065 && y<.62 && abs(y-.36)>.024) paint = vec3(.22,.105,.046);
              paint = mix(paint,cream*.72,reja);
              if (length(vec2(u-.113,y-.319))<.015) paint = vec3(1.,.65,.17);
            }
          } else if (!entrada && abs(y-.5)<.217) {
            if (wood && x>.213 && x<.355) {
              paint = diffuseColor.rgb*.32;
              if (x<.34 && x>.23 && fract(y*32.)>.24) paint *= 1.6;
            }
            if (x<.212) {
              paint = cream;
              if (x<.18 && x>.009 && abs(y-.5)<.183 && abs(y-.55)>.012) {
                paint = vec3(.024,.071,.105)*(.52+1.45*y);
                if (y>.62) paint *= 1.45;
                paint = mix(paint,cream*.76,reja);
                totalEmissiveRadiance += night*lit*detail*(1.-reja)*mix(vec3(.62,.69,.72),vec3(1.,.52,.16),smoothstep(.1,.5,semilla));
              }
            }
          } else if (!entrada && x<.24 && y>.25 && y<.285) paint = cream;
        }
      }
      diffuseColor.rgb = mix(diffuseColor.rgb,paint,detail);`);
  };
  return mat;
}

export function signAtlas(signs) {
  const cells = new Map();
  const key = (names,painted) => (painted ? 'p:' : 'n:')+names.join(' · ');
  for (const [,names,painted] of signs) cells.set(key(names,painted),null);
  const count = cells.size;
  const rows = Math.max(1,Math.ceil(count/8));
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = rows*48;
  const g = canvas.getContext('2d'), pos = [], uv = [];
  let next = 0;
  return {
    add(points,names,pintado) {
      const label = key(names,pintado), index = cells.get(label), i = index ?? next++;
      const x = (i%8)*256, y = Math.floor(i/8)*48;
      if (index===null) {
        cells.set(label,i);
        g.fillStyle = '#ffefc4'; g.fillRect(x,y,256,48);
        g.fillStyle = ['#106168','#ae4736','#213858'][i%3]; g.fillRect(x+3,y+3,250,42);
        g.fillStyle = '#fff5db'; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (pintado) {
          g.font = 'italic bold 30px cursive';
          const letras = [...names[0]], paso = Math.min(17,230/letras.length);
          letras.forEach((c,j) => g.fillText(c,x+128+(j-(letras.length-1)/2)*paso,y+24+2*Math.sin(j),paso+1));
        } else {
          g.font = 'bold 27px sans-serif'; g.fillText(names.join(' · '),x+128,y+25,236);
        }
      }
      for (const k of [0,1,2,0,2,3]) {
        pos.push(...points[k]); uv.push((x+(k<2 ? 255 : 1))/canvas.width,1-(y+(k===1 || k===2 ? 1 : 47))/canvas.height);
      }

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
