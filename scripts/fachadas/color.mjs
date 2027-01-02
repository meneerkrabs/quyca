import { build } from 'esbuild';
import { open } from '../../test/browser.mjs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Banco de color con el material y la luz del juego a mediodía.
const [destino,nombre] = process.argv.slice(2);
const fichas = JSON.parse(readFileSync('data/fachadas/-741_45.json')).fichas.filter(f=>f.lote===1);
assert.equal(fichas.length,80);
mkdirSync(destino,{recursive:true});
const modulo = await build({stdin:{resolveDir:process.cwd(),contents:`
  export { construir } from './src/bogota/fachadas.js';
  export { geometria } from './src/continente/carga.js';
  export { Scene, Mesh } from 'three';`}, bundle:true,write:false,globalName:'pruebaColor'});
const {page,close,errors} = await open({
  query:'test&hora=12&nivel=escritorio&lugar=4.5962,-74.0723&mapa=https://meneerkrabs.github.io/quyca-mapa/mapa/v2026-12-30/',
  beforeNavigation:p=>p.setViewportSize({width:640,height:360}),
});
try {
  await page.addScriptTag({content:modulo.outputFiles[0].text});
  await page.waitForFunction(()=>{
    let listo=false;
    quyca.ctx.scene.traverse(o=>{if(o.material?.name==='Pañete de la Carrera 3' && o.material.map?.image) listo=true;});
    return listo;
  });
  if (nombre==='sinMapa') await page.evaluate(()=>quyca.ctx.scene.traverse(o=>{
    const m=o.material;
    if(m?.name==='Pañete de la Carrera 3'){ m.map=null; m.needsUpdate=true; }
  }));
  for (const ficha of fichas) {
    const resultado=await page.evaluate(f=>{
      const {renderer,camera,scene:mundo}=quyca.ctx;
      const {Scene,Mesh,construir,geometria}=pruebaColor;
      const scene=new Scene(), cam=camera.clone(), pared=f.pared;
      let material;
      mundo.traverse(o=>{
        if(o.material?.name==='Pañete de la Carrera 3') material=o.material;
        if(o.isDirectionalLight || o.isHemisphereLight) scene.add(o.clone());
      });
      // Aislar el frente de vecinos y tráfico sin girarlo respecto al sol.
      const [[a,b],[c,d]]=f.extremos, ancho=Math.hypot(c-a,d-b);
      const x=(a+c)/2,z=(b+d)/2,u=f.lado*(d-b)/ancho,v=f.lado*(a-c)/ancho;
      const ring=[...f.extremos,[c-u*4,d-v*4],[a-u*4,b-v*4]];
      const lote=construir({ix:-741,iz:45,height:()=>0},[{id:f.huella,ring}],new Map([[f.huella,f]]),x,z,true);
      const g=geometria(lote);
      scene.add(new Mesh(g,material));
      const distancia=Math.max(ancho*.5,f.altura*.88);
      cam.position.set(u*distancia,f.altura/2,v*distancia);
      cam.lookAt(0,f.altura/2,0);
      cam.fov=68;
      cam.aspect=16/9;
      cam.updateProjectionMatrix();
      const gl=renderer.getContext(), w=gl.drawingBufferWidth,hg=gl.drawingBufferHeight;
      const leer=()=>{
        renderer.render(scene,cam);
        const p=new Uint8Array(w*hg*4);
        gl.readPixels(0,0,w,hg,gl.RGBA,gl.UNSIGNED_BYTE,p);
        return p;
      };
      const foto=leer(), imagen=renderer.domElement.toDataURL('image/jpeg',.92);
      // Segunda pasada: marcar solo los fragmentos visibles del paño por su color lineal.
      if(!material.marca){
        material.marca={value:material.color.clone()};
        const original=material.onBeforeCompile;
        material.onBeforeCompile=s=>{
          original(s);
          s.uniforms.marca=material.marca;
          s.fragmentShader='uniform vec3 marca;\n'+s.fragmentShader.replace('#include <dithering_fragment>', `
            vec3 delta = abs(vColor.rgb-marca);
            if(max(max(delta.r,delta.g),delta.b)<.002) gl_FragColor=vec4(1.,0.,1.,1.);`);
        };
        material.needsUpdate=true;
      }
      material.marca.value.setHex(pared);
      const mapa=leer(), canales=[[],[],[]];
      material.marca.value.setScalar(-1);
      for(let i=0;i<foto.length;i+=4) if(mapa[i]===255 && !mapa[i+1] && mapa[i+2]===255)
        canales.forEach((c,j)=>c.push(foto[i+j]));
      g.dispose();
      return {imagen,n:canales[0].length,rgb:canales.map(c=>c.sort((a,b)=>a-b)[c.length>>1])};
    },ficha);
    console.log(ficha.lectura,resultado.n,...resultado.rgb);
    assert.ok(resultado.n>50);
    writeFileSync(`${destino}/${ficha.lectura}-${nombre}.jpg`,Buffer.from(resultado.imagen.split(',')[1],'base64'));
  }
  assert.deepEqual(errors,[]);
} finally { await close(); }
