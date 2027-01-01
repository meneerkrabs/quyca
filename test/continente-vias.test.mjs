import test from 'node:test';
import assert from 'node:assert/strict';
import { dividir, calles, terreno } from '../src/continente/malla.js';
import { mundo, W, H } from '../src/continente/mundo.js';
import { aplicar, rasante, plataforma, perfiles } from '../src/continente/vias.js';
test('Solo el mapa nacional normal activa la rasante publicada por defecto', async () => {
  const { seleccion } = await import('../src/continente/vias.js');
  const { MAPA } = await import('../src/continente/red.js');
  const q = new URLSearchParams();
  assert.deepEqual(seleccion(q, MAPA), {
    url: 'https://meneerkrabs.github.io/quyca-vias/vias/v1/',
    firma: '550c70487dbbb5464e75097d96b8120f3bcc32cfe863e4d147d902d1e32f8b07',
  });
  assert.equal(seleccion(q, './otra/'), undefined);
  q.set('test', '');
  assert.equal(seleccion(q, MAPA), undefined);
  q.set('vias', './prueba/');
  assert.deepEqual(seleccion(q, MAPA), {url:'./prueba/'});
});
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
test('Índice fijado, perfil ausente, cancelado o intercambiado sin depender de la red', async t => {
  const {suma}=await import('../src/continente/red.js');
  const f={id:'-746_50',sha256:'0'.repeat(64)};
  const base={suma:'1'.repeat(64),mapa:new Map([[f.id,f]])};
  const real=JSON.stringify({capa:'vias/v1',mapa:'v2026-12-30',mapa_sha256:base.suma,
    teselas:[{id:f.id,fuente:f.sha256,archivo:`t${f.id}.qv`,bytes:archivo.length,sha256:await suma(archivo)}]});
  const firma=await suma(new TextEncoder().encode(real));
  let modo='bien';
  t.mock.method(globalThis,'fetch',async (url,{signal})=>{
    if(url.pathname.endsWith('indice.json'))return new Response(real);
    if(modo==='ausente')return new Response(null,{status:404});
    if(modo==='lento')return new Promise((_,reject)=>{
      signal.throwIfAborted();signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    });
    return new Response(modo==='bien'?archivo:archivo.slice().reverse());
  });
  const leer=perfiles('https://example.invalid/',base,firma);
  const c=new AbortController();
  assert.deepEqual(new Uint8Array(await leer(f,c.signal)),archivo);
  await assert.rejects(perfiles('https://example.invalid/',base,f.sha256)(f,c.signal),/SHA-256/);
  modo='otro';assert.equal(await leer(f,c.signal),undefined);
  modo='ausente';await assert.rejects(leer(f,c.signal),/404/);
  modo='lento';const pendiente=leer(f,c.signal);c.abort();await assert.rejects(pendiente,{name:'AbortError'});
});
test('El pretil impide saltar a la calzada inferior, sin bloquear el paso por debajo', () => {
  const w=mundo({x:10,z:10});
  const superior={id:1,bridge:true,line:[[1,10],[30,10]],width:8,cotas:[107,107]};
  const inferior={id:2,line:[[10,1],[10,30]],width:8,cotas:[100,100]};
  w.tiles.set('-819_134',{relieve:{height:()=>100,tierra:()=>true}});
  w.blocks.set(0,{x:0,z:0,key:0,datos:{roads:[superior,inferior],buildings:[],trees:[]}});
  for(const y of [107,100]){
    const p={x:10,z:13.9,y,speed:2},d={dx:0,dz:.3};
    w.actualizar(p);w.limitar(p,d);
    assert.equal(d.dz,y===107?0:.3);
  }
});
test('Tablero cerrado, pasamanos y pilas fuera de la calzada inferior', () => {
  const r={bridge:true,width:8,kind:'primary',line:[[10,10],[25,10],[40,10]],cotas:[20,20,20]};
  const bajo={width:6,kind:'primary',line:[[10,0],[10,20]],cotas:[10,10]};
  const t={X0:0,Z0:0,dx:W/20,dz:H/20,height:()=>10,plataforma:plataforma([r,bajo],()=>10)};
  const [g]=dividir(t,{roads:[r],buildings:[],trees:[],areas:[]});
  const {position:p}=calles(t,g,0,0);
  const puntos=Array.from({length:p.length/3},(_,i)=>Array.from(p.slice(i*3,i*3+3)));
  assert.ok(puntos.every(([,y])=>y>19));
  assert.ok(puntos.some(([,y])=>y>21.1));
  assert.ok(puntos.some(([,y,z])=>Math.abs(y-19.55)<.001 && z===14));
  t.plataforma=plataforma([r],()=>10);
  const pila=calles(t,g,0,0).position;
  assert.ok(pila.some((n,i)=>i%3===1 && n<10));
});
test('El contacto trasero en la boca no depende del DEM vecino pendiente', () => {
  const tubo={tunnel:true,width:8,line:[[0,0],[12,0]],cotas:[25,25.6]};
  const h=plataforma([tubo],x=>x<0?NaN:28);
  assert.equal(h(-1,0,false,25),25);
  assert.ok(Number.isNaN(h(-20,0,false,25)));
});
test('En el cruce a nivel no cambiar de carril por una vía transversal más próxima', () => {
  const w=mundo({x:10,z:10});
  const a={id:1,width:8,line:[[0,10],[10,10],[20,10]],cotas:[99.2,100,100.8]};
  const b={id:2,width:4,line:[[10,0],[10,10],[10,20]],cotas:[101,100,99]};
  w.tiles.set('-819_134',{relieve:{height:()=>100,tierra:()=>true}});
  w.blocks.set(0,{x:0,z:0,key:0,datos:{roads:[a,b],buildings:[],trees:[]}});
  for(const yaw of [Math.PI/2,-Math.PI/2,0,Math.PI]) {
    const p={x:10.4,z:10.6,y:100,yaw};w.actualizar(p);
    assert.equal(w.space.at(p.x,p.z),Math.abs(Math.sin(yaw))>.5?a:b);
  }
});
test('Un ramal de servicio no sustituye el eje al rozar la bifurcación', () => {
  const principal={width:9,line:[[0,0],[10,0]],cotas:[100,100.6]};
  const rama={width:4,line:[[0,0],[10,3]],cotas:[100,99.4]};
  const h=plataforma([rama,principal],()=>100,{x:1,z:.24,yaw:Math.PI/2});
  assert.equal(h.via(1,.24,100),principal);
  assert.equal(h.via(6,1.8,100),rama);
});
test('La diagonal de una celda fina no atraviesa la pared del túnel', () => {
  const tubo={tunnel:true,width:8,line:[[0,0],[18,0]],cotas:[100,100]};
  const h=plataforma([tubo],()=>500);
  const diagonal=Math.hypot(W/160,H/160);
  assert.ok(h(9,4+diagonal,true)<100);
  assert.equal(h(9,18,true),500);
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
