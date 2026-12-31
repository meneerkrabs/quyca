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
