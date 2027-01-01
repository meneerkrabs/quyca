import test from 'node:test';
import assert from 'node:assert/strict';
import { dividir, calles, terreno } from '../src/continente/malla.js';
import { mundo, W, H } from '../src/continente/mundo.js';
import { aplicar, rasante, plataforma } from '../src/continente/vias.js';
test('Sobre el viaducto y debajo: conservar el nivel incluso al girar', () => {
  const superior={id:1,bridge:true,line:[[-15,0],[15,0]],width:8,cotas:[107,107]};
  const inferior={id:2,line:[[0,-15],[0,15]],width:8,cotas:[100,100]};
  const altura=plataforma([superior,inferior],()=>100);
  for(const x of [-3,0,3,0,-3]) {
    assert.equal(altura(x,0,false,106.9),107);
    assert.equal(altura(x,0,false,100),100);
    assert.equal(altura.via(x,0,100),inferior);
    assert.equal(altura.via(x,0,107),superior);
  }
});
test('El detalle lejano conserva el contorno de la plataforma con menos caras', () => {
  const t={X0:0,Z0:0,dx:W/20,dz:H/20,height:(x,z)=>x*.1+z*.1,plataforma:{cerca:()=>true}};
  const borde=m=>{
    const puntos=new Set();
    for(let i=0;i<m.position.length;i+=3){
      const [x,y,z]=m.position.subarray(i,i+3);
      if(!x||!z||x>W-.01||z>H-.01)puntos.add(`${x}:${y}:${z}`);
    }
    return puntos;
  };
  const cerca=terreno(t,0,0,true),lejos=terreno(t,0,0,false);
  assert.deepEqual(borde(cerca),borde(lejos));
  assert.ok(lejos.index.length<cerca.index.length/3);
});
const via = () => ({ line: [[0,0],[10,0]], width: 6 });
const archivo = Uint8Array.from([81,86,49,0,...Array(32).fill(0),1,0,2,0,0,144,78,232,7]);
test('Perfil milimétrico sin inclinación transversal', () => {
  const r = via();
  aplicar(archivo.buffer,'0'.repeat(64),[r]);
  for (const d of [-3,0,3]) assert.equal(rasante(r,0,0.5,d),0.25);
});
test('Datos truncados, intercambiados o sobrantes no modifican las vías', () => {
  const r=via();
  for (const b of [archivo.slice(0,-1), Uint8Array.from([...archivo,0])])
    assert.throws(()=>aplicar(b.buffer,'0'.repeat(64),[r]));
  assert.throws(()=>aplicar(archivo.buffer,'1'.repeat(64),[r]));
  assert.deepEqual(r,via());
});
test('Calzada, ruedas y ladera comparten altura en ambos sentidos', () => {
  const r={ ...via(), kind:'primary', line:[[5,10],[15,10]], cotas:[20,20.5] };
  const t={ X0:0, Z0:0, dx:W/20, dz:H/20, height:(x,z)=>50+z, tierra:()=>true };
  const [g]=dividir(t,{roads:[r], buildings:[], trees:[], areas:[]});
  const lote=calles(t,g,0,0);
  assert.ok(Math.abs(lote.position[1]-20)<0.02);
  const w=mundo({x:10,z:10});
  w.tiles.set('-819_134',{relieve:t});
  w.blocks.set(0,{x:0,z:0,key:0,datos:g});
  w.actualizar(w.spawn);
  for(const x of [6,10,14,10,6]) for(const z of [8,10,12])
    assert.ok(Math.abs(w.space.ground(x,z)-(20+(x-5)*.05))<1e-5);
});
