import test from 'node:test';
import assert from 'node:assert/strict';
import { night } from '../src/interiors/night.js';

function grupo() {
  let now = 0;
  const peers = new Map([['b',{}],['c',{}]]), clock = {day:2,hours:22};
  const mensajes = [];
  const net = {id:'a',host:true,hostId:'a',send:(type,data) => mensajes.push(data)};
  const n = night({peers,net,clock},() => now);
  n.request();
  const vote = (from,yes=true,id=mensajes[0].id) => n.receive({from,type:'night',data:{op:'vote',id,yes}});
  return {n,peers,clock,net,vote,fin:()=>{now=31000;n.update();}};
}

test('Voto pendiente: silencio, rechazo, salida y nuevo participante', () => {
  for (const modo of ['silencio','no','sale','entra','cambio']) {
    const {n,peers,clock,vote,fin,net} = grupo();
    vote('b');
    assert.equal(clock.hours,22);
    if (modo === 'silencio') fin();
    if (modo === 'no') vote('c',false);
    if (modo === 'sale') peers.delete('c');
    if (modo === 'entra') peers.set('d',{});
    if (modo === 'cambio') {net.host=false;net.hostId='b';}
    n.update();
    vote('c');
    assert.equal(clock.day,modo==='sale'?3:2);
  }
});

test('Un solo salto incluso si llega dos veces la confirmación', () => {
  const {vote,clock} = grupo();
  vote('c'); vote('b'); vote('b');
  assert.deepEqual(clock,{day:3,hours:7});
});

test('Una solicitud retrasada no equivale a un voto para otro amanecer', () => {
  const clock = {day:3,hours:21}, peers = new Map([['b',{}]]);
  const n = night({clock,peers,net:{id:'a',host:true,hostId:'a',send(){}}});
  n.receive({type:'night',from:'b',data:{op:'request',day:3}});
  n.vote(true);
  assert.equal(clock.hours,21);
});

test('Cambio de anfitrión: ignorar el mensaje pendiente y conservar el salto ya acordado', () => {
  for (const confirmed of [false,true]) {
    const clock = {day:3,hours:22}, peers = new Map([['a',{}]]);
    const net = {id:'b',host:false,hostId:'a',send(){}};
    const n = night({clock,peers,net});
    const receive = op => n.receive({type:'night',from:'a',data:{op,id:'abc',day:4,members:['a','b']}});
    receive('ask'); n.vote(true);
    if (confirmed) receive('commit');
    net.host = true; net.hostId = 'b'; n.update();
    receive('commit');
    assert.equal(clock.day,confirmed?4:3);
    assert.equal(clock.hours,confirmed?7:22);
  }
});
import * as protocolo from '../src/net/protocol.js';

test('El sucesor pierde la confirmación y recupera el amanecer de un testigo', () => {
  const make = id => {
    const peers = new Map(['a','b','c'].filter(x=>x!==id).map(x=>[x,{}]));
    const clock = {day:2,hours:22,rate:0}, out = [];
    const net = {id,host:id==='a',hostId:'a',send:(type,data)=>out.push({from:id,type,data})};
    const n = night({net,clock,peers});
    return {net,clock,n,out,peers};
  };
  const a=make('a'), b=make('b'), c=make('c');
  a.n.request();
  for (const p of [b,c]) {
    p.n.receive(a.out[0]); p.n.vote(true); a.n.receive(p.out[0]);
  }
  c.n.receive(a.out[1]);
  const decision = {id:a.out[0].data.id,day:3,hours:7};
  assert.deepEqual(a.net.morning,decision);
  assert.deepEqual(c.net.morning,decision);
  for (const p of [b,c]) {
    p.peers.delete('a'); p.net.hostId='b'; p.net.host=p===b; p.n.update();
  }
  const packet = x => ['w',x,[0,0,0,0,0,false,0,false],null];
  const old = [22,2,0], shared = [7,3,0,decision];
  assert.ok(protocolo.valid(packet(old)) && protocolo.valid(packet(shared)));
  for (const bad of [{day:4},{hours:8},{id:[]},{id:''}])
    assert.ok(!protocolo.valid(packet([7,3,0,{...decision,...bad}])));
  assert.equal(protocolo.syncClock(c,old),false);
  assert.equal(c.clock.day,3);
  b.n.receive(c.out.at(-1));
  assert.deepEqual(b.net.morning,decision);
  assert.equal(b.clock.day,3);
  assert.equal(b.clock.hours,7);
  const d=make('d');
  protocolo.syncClock(d,shared);
  assert.deepEqual(d.net.morning,decision);
  d.clock.hours=8;
  protocolo.syncClock(d,old);
  assert.equal(d.clock.hours,8);
  b.n.receive(c.out.at(-1));
  assert.equal(b.clock.day,3);
});
test('El consentimiento solo vale para la solicitud, el anfitrión y el amanecer originales', () => {
  for (const caso of ['otra','anfitrión','día','misma']) {
    const clock={day:2,hours:22}, peers=new Map([['a',{}],['c',{}]]), out=[];
    const net={id:'b',host:false,hostId:'a',send:(type,data)=>out.push(data)};
    const n=night({net,peers,clock});
    n.request();
    if (caso==='anfitrión') net.hostId='c';
    if (caso==='día') clock.day++;
    n.receive({type:'night',from:net.hostId,data:{op:'ask',id:'consulta',members:['a','b','c'],
      day:clock.day+1,request:caso==='otra'?'otra':out[0].request}});
    assert.equal(n.pending,caso!=='misma',caso);
    assert.equal(out.length,caso==='misma'?2:1);
  }
});
