import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { follow } from '../src/drive/camera.js';

for(const kind of ['auto','taxi','bus']) test('cámara sobre el techo y transición suave: '+kind,()=>{
  const bus=kind==='bus';
  const o={kind,x:0,z:2,dx:0,dz:1,r:bus?1.06:.88,end:bus?2.42:1.13};
  const camera=new THREE.PerspectiveCamera(60,16/9);
  const update=follow({THREE,camera,player:{vehicle:'golfkar',x:0,y:0,z:0,yaw:0},input:{},dynamic:new Map([[1,o]])},
    {ground:()=>0,wall:()=>false});
  for(o.z=2;o.z<=7;o.z++) {
    for(let i=0;i<120;i++) update(1/60);
    const {y,z}=camera.position;
    const front=o.z-o.end-o.r;
    assert.ok(z<front || z<5.2 && y>(bus?4.2:3.25),`${o.z}: ${y},${z}`);
    if(bus && o.z===6) {
      camera.updateMatrixWorld();
      const roof=new THREE.Vector3(0,3.25,front).project(camera);
      assert.ok(roof.y<-1 || z<front,`techo ${roof.y}`);
    }
    if(!bus) assert.ok(Math.atan2(y-1,z)<.57);
  }
  for(let i=0;i<180;i++) {
    o.x+=.08;
    const prev=camera.position.clone(); update(1/60);
    assert.ok(prev.distanceTo(camera.position)<.16);
  }
  assert.ok(camera.position.z>6.6);
});
test('un bus transversal en una subida deja libre la cámara desde el primer cuadro',()=>{
  const camera=new THREE.PerspectiveCamera(60,.47), dynamic=new Map();
  const actualizar=follow({THREE,camera,player:{vehicle:'auto',x:0,y:0,z:0,yaw:0},input:{},dynamic},
    {ground:()=>0,wall:()=>false});
  actualizar(1/60);
  dynamic.set(1,{kind:'bus',modelo:'camion',x:0,y:1.2,z:8,dx:1,dz:0,r:1.06,end:2.42});
  actualizar(1/60);
  assert.ok(camera.position.y>5 || camera.position.z<6);
});
