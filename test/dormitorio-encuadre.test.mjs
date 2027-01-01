import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera,Vector3 } from 'three';
import { lodging } from '../src/interiors/lodging.js';
import { terrace } from '../src/interiors/terrace.js';
import { dorm } from '../src/interiors/stay.js';
import { dispose } from '../src/interiors/scene.js';
import { frameDorm } from '../src/interiors/bedroom.js';

// Geometría real con lienzos sin rasterizar. El navegador mide también el panel de verdad.
for(const [w,h] of [[1280,720],[390,844]]) test(`Rótulos del dormitorio y del café dentro del encuadre ${w} × ${h}`,()=>{
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try {
    for(const mode of ['beds','breakfast']) {
      const beds=mode==='beds', group=beds?lodging(dorm,true):terrace(true);
      const camera=new PerspectiveCamera(68,1,.045,32);
      frameDorm(camera,w/h,mode);
      camera.position.set(0,1.58,beds?-.46:.63);
      camera.rotation.set(beds?-.08:-.45,beds?0:Math.PI,0,'YXZ');
      camera.updateMatrixWorld(); group.updateMatrixWorld();
      const signs=group.children.filter(m=>m.material.map);
      assert.equal(signs.length,beds?9:1);
      for(const m of signs) {
        if(m.rotation.y===Math.PI && beds) continue; // Salida, detrás de la cámara.
        const pos=m.geometry.attributes.position;
        const corners=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).project(camera));
        const x=corners.map(v=>Math.round((1+v.x)*w/2)), y=corners.map(v=>Math.round((1-v.y)*h/2));
        const rect=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
        assert.ok(rect[0]>=3 && rect[2]<=w-3 && rect[1]>75 && rect[3]<(beds?430:260),JSON.stringify({mode,rect}));
        assert.ok(rect[3]-rect[1]>=17,JSON.stringify({mode,rect}));
      }
      dispose(group);
    }
  } finally {delete globalThis.document;}
});
