import test from 'node:test';
import assert from 'node:assert/strict';
import {grupo} from '../src/salitre/grupo.js';
import {fresh,restore} from '../src/game/state.js';
import {operar} from '../src/salitre/tiquete.js';

async function sala(){
  const cola=[];
  const personas=await Promise.all(['a','b','c'].map(async id=>{
    const net={id,hostId:'a',send:(type,data)=>cola.push({from:id,type,data:structuredClone(data)})};
    const peers=new Map(['a','b','c','mirón'].filter(x=>x!==id).map(x=>[x,{}]));
    const s=fresh();operar(s,'comprar');operar(s,'subir');
    const g=await grupo({net,peers},'salitre:600',192,prueba=>operar(s,'confirmar',prueba));
    return {net,peers,s,g};
  }));
  async function paso(n=1,filtro=()=>true){
    while(n--){
      for(const c of personas)c.g.tick(.4);
      for(const msg of cola.splice(0))for(const c of personas)if(c.net.id!==msg.from&&filtro(msg,c.net.id))await c.g.recibir(msg);
    }
  }
  await paso(6);
  const [a,b,c]=personas;
  assert.deepEqual(a.g.ids,['a','b','c']);
  assert.ok(a.g.partir());await paso(4);
  return {a,b,c,paso};
}

test('la llegada se guarda antes de fin parcial; al perder al conductor se recupera sin pagar',async()=>{
  const {a,b,c,paso}=await sala();
  for(const x of [a,b,c])x.g.votar();
  await paso(8,(msg,id)=>!msg.data.fin||id==='b');
  assert.ok(a.g.fin && b.g.fin && !c.g.fin);
  c.peers.delete('a'); c.g.tick(.1);
  assert.ok(c.g.fin && !c.g.pausa);
  for(const x of [a,b,c]){
    const s=restore(JSON.parse(JSON.stringify(x.s)));
    assert.equal(s.pasaje.estado,'confirmado');
    assert.throws(()=>restore({...s,pasaje:{...s.pasaje,prueba:null}}));
    assert.ok(operar(s,'llegar'));assert.ok(!operar(s,'llegar'));
    assert.equal(s.cash,36000);assert.equal(s.terminal,'villa');
  }
});

test('si falta prueba de B a C, los recibos de A y B no autorizan la llegada',async()=>{
  const {a,b,c,paso}=await sala();
  for(const x of [a,b,c])x.g.votar();
  await paso(10,(msg,id)=>{
    if(msg.from==='b'&&id==='c')msg.data.prueba=false;
    return true;
  });
  assert.ok(a.s.pasaje.prueba&&b.s.pasaje.prueba&&!c.s.pasaje.prueba);
  for(const x of [b,c]){
    x.peers.delete('a');x.g.tick(.4);
    assert.ok(x.g.pausa&&!x.g.fin);
    const s=restore(JSON.parse(JSON.stringify(x.s)));
    assert.equal(s.pasaje.estado,'abordo');assert.ok(!operar(s,'llegar'));
    assert.equal(s.cash,36000);
  }
});

test('sin voto directo no hay prueba, incluso con anuncio de fin o al recargar',async()=>{
  const {a,b,c,paso}=await sala();
  for(const x of [a,b,c])x.g.votar();
  await paso(5,(msg,id)=>{
    if(msg.from==='a')msg.data.fin=true;
    return !(msg.from==='b'&&id==='c');
  });
  c.peers.delete('a');c.g.tick(.2);
  assert.ok(c.g.pausa&&!c.g.fin);
  assert.ok(!operar(restore(c.s),'llegar'));
  assert.ok(!a.g.fin);
});

test('otro destino y un espectador tardío no forman parte del bus',async()=>{
  const {a,b,c,paso}=await sala();
  for(const x of [a,b,c]){
    x.peers.set('tarde',{}); x.peers.delete('mirón');
    x.g.recibir({from:'tarde',type:'salitre:bus',data:{ruta:'villa:960',id:crypto.randomUUID(),grupo:[],avance:0}});
  }
  await paso(3);
  assert.ok(a.g.avance>0&&!a.g.pausa);assert.equal(a.g.ids.length,3);
});

test('sin votos hay que completar el recorrido, incluso si cambia el anfitrión de la sala',async()=>{
  const {a,b,c,paso}=await sala();
  for(const x of [a,b,c])x.net.hostId='mirón';
  await paso(450);
  for(const x of [a,b,c])assert.ok(!x.g.fin&&!x.g.pausa&&x.s.pasaje.estado==='abordo');
  await paso(50);
  for(const x of [a,b,c])assert.ok(x.g.fin&&x.s.pasaje.prueba.motivo==='tiempo');
});

test('un pasajero en otra terminal no impide partir ni obliga a esperar su voto',async()=>{
  const net={id:'b',hostId:'a',send(){}};
  const g=await grupo({net,peers:new Map([['a',{}]])},'salitre:600',192,()=>true);
  g.recibir({from:'a',type:'salitre:bus',data:{ruta:'villa:960',id:crypto.randomUUID(),grupo:[],avance:0}});
  assert.ok(g.partir());g.tick(.5);g.votar();g.tick(.5);
  assert.deepEqual(g.ids,['b']);assert.ok(g.fin);
});
