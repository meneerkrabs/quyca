import test from 'node:test';
import assert from 'node:assert/strict';
import datos from '../data/estaciones.json' with {type:'json'};
import { anden } from '../src/continente/vida/anden.js';

test('el andén deja libres la bahía, el islero, las columnas y el acceso',()=>{
  for(const grande of [0,1]) {
    const [,,,,x,z,dx,dz,,a,b]=datos.estaciones.find(f=>f[8]===grande);
    const yaw=Math.atan2(dx,dz)+(grande?0:Math.PI/2), u=Math.cos(yaw),v=Math.sin(yaw);
    function nace(X,Z) {
      const lista=[],ctx={world:{listo:()=>true,height:()=>0},player:{x:X+10,z:Z,yaw:0},
        dynamic:new Map(),drive:{space:{wall:()=>false}},clock:{hours:12}};
      const e={a:{x:X-5,z:Z-3.045-.5**1.55*1.415},road:{width:6},length:10,dx:1,dz:0};
      anden(ctx,lista,()=>.5)(0,[e],1,true,[]);
      return lista.length;
    }
    assert.equal(nace(x+30,z),1);
    for(const [i,j] of [[0,0],[0,2.5],[-1.04,2.36],...(grande?[[2.7,2.65],[-2.7,2.65]]:[])])
      assert.equal(nace(x+i*u+j*v,z-i*v+j*u),0);
    assert.equal(nace((x+a)/2,(z+b)/2),0);
  }
});
