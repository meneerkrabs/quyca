import test from 'node:test';
import assert from 'node:assert/strict';
import {brisa,crear,mover,trazar,cruce,plaza} from '../src/salitre/cometas.js';

test('al reabrir no reaparece una posición anterior a la retirada en la misma conexión',()=>{
  let enlace={};
  const ctx={net:{id:'a',send(){},enlace:()=>enlace},peers:new Map([['b',{}]])};
  const posicion={type:'villa:cometa',from:'b',data:{n:21,c:crear(true,24)}};
  const a=plaza(ctx);
  a.recibir(posicion);assert.equal(a.otros.size,1);
  a.recibir({...posicion,data:{n:22,c:null}});assert.equal(a.otros.size,0);
  a.salir();
  const otra=plaza(ctx);
  otra.recibir(posicion);assert.equal(otra.otros.size,0);
  otra.recibir({...posicion,data:{n:23,c:posicion.data.c}});assert.equal(otra.otros.size,1);
  otra.salir();
  enlace={};
  const nueva=plaza(ctx);
  nueva.recibir({...posicion,data:{n:1,c:posicion.data.c}});assert.equal(nueva.otros.size,1);
});

test('una retirada recibida a pie también invalida mensajes tardíos sin acumular oyentes',()=>{
  const enlaces=new Map([['b',{}]]),oyentes=[];
  const ctx={bus:{on:(tipo,f)=>oyentes.push(f)},net:{id:'a',send(){},enlace:id=>enlaces.get(id)},peers:enlaces};
  const enviar=(n,c)=>oyentes.forEach(f=>f({type:'villa:cometa',from:'b',data:{n,c}}));
  plaza(ctx).salir();enviar(8,null);
  const a=plaza(ctx);assert.equal(oyentes.length,1);
  enviar(7,crear(false,16));assert.equal(a.otros.size,0);
  enviar(9,crear(false,16));assert.equal(a.otros.size,1);
  enlaces.set('b',{});a.tick(performance.now(),crear(true,24));assert.equal(a.otros.size,0);
});

test('dos hilos se cruzan sin cortar el vuelo ni dejar trazos al salir',()=>{
  const uno={...crear(false,16),altura:.6,x:.8},dos={...uno,x:-.8};
  const peers=new Map([['b',{}]]), mensajes=[];
  const red=plaza({peers,net:{id:'a',enlace:id=>peers.get(id),send:(type,data)=>mensajes.push({type,data})}});
  const ver=()=>trazar('a',uno,red.otros);
  const enviar=(n,c)=>red.recibir({type:'villa:cometa',from:'b',data:{n,c}},0);
  enviar(1,{...dos,x:NaN});assert.equal(ver().length,1);
  enviar(2,dos);assert.equal(ver().length,2);assert.ok(cruce(...ver()));
  enviar(3,null);enviar(2,dos);assert.equal(ver().length,1);
  enviar(4,dos);red.tick(3000,uno);assert.equal(ver().length,1);
  enviar(5,dos);peers.clear();red.tick(3100,uno);assert.equal(ver().length,1);
  red.salir();assert.equal(mensajes.at(-1).data.c,null);
});

test('con viento del juego se pueden cruzar y volver a separar las líneas',()=>{
  const a=crear(true,24),b=crear(false,16);
  const lineas=()=>trazar('a',a,new Map([['b',b]]));
  for(const signo of [1,-1]){
    for(let i=0;i<80;i++){
      const v=brisa({wind:5,windDir:70},i/10);
      mover(a,v,signo,1,.1);mover(b,v,-signo,1,.1);
    }
    assert.equal(cruce(...lineas()),signo===1);
    assert.equal(b.hilo,16);
    assert.ok(lineas().every(l=>l.x>.065&&l.x<.935&&l.y<=.95));
  }
});

test('la calma baja la cometa y las ráfagas son reproducibles',()=>{
  const c=crear(true,24), w={wind:5,windDir:90};
  assert.deepEqual(brisa(w,3),brisa(w,3));
  assert.notEqual(brisa(w,0).fuerza,brisa(w,3).fuerza);
  for(let i=0;i<100;i++)mover(c,brisa(w,i/10),1,1,.1);
  assert.equal(c.hilo,24);assert.ok(c.altura>.4);
  for(let i=0;i<100;i++)mover(c,brisa({...w,wind:0},i/10),-1,-1,.1);
  assert.equal(c.hilo,4);assert.ok(c.altura<.01);
});
