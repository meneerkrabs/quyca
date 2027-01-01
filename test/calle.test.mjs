import test from 'node:test';
import assert from 'node:assert/strict';
import {suspension, bags, exhaust, drift, yielding, dodge} from '../src/life/calle.js';
import {mix, radios} from '../src/life/radios.js';
import {traffic} from '../src/life/traffic.js';
import {makeContext} from '../src/context.js';
import {makeSpace} from '../src/drive/space.js';

const road={name:'Circunvalar',kind:'trunk',width:8,line:[[0,0],[100,0],[200,0],[300,0]]};
const world={roads:[road],areas:[],height:()=>0,land:[[[-10,-10],[310,-10],[310,10],[-10,10]]],buildings:[]};
test('relevo: moto, auto y bus frenan ante un peatón que aparece de golpe',()=>{
  for(const type of [1,7,9]) {
    const ctx=makeContext(world,{quality:'laag'});
    ctx.net.host=false;
    Object.assign(ctx.player,{mode:'voet',vehicle:'voet',x:46,z:2});
    const fleet=traffic(ctx,()=>.5,()=>true,7);
    fleet.apply([[1,type,4000,200,1000,0,157],[2,7,3100,200,700,0,157]]);
    ctx.net.host=true;
    for(let i=0;i<60;i++) {
      fleet.update(.05,[]);
      const [a,b]=fleet.cars;
      assert.ok(a.x+a.r+a.end+.32<46);
      assert.ok(b.x+b.r+b.end<a.x-a.r-a.end);
    }
    const car=fleet.cars[0],x=car.x;
    ctx.player.z=7;
    for(let i=0;i<30;i++) fleet.update(.05,[{x:x+2,z:2,r:.1,small:true,vx:0,vz:0}]);
    assert.ok(car.x>x+2);
  }
});
test('a pie no se atraviesa el morro del bus; las lagartijas no bloquean',()=>{
  const c={x:30,z:2,dx:1,dz:0,end:2.42,r:1.06,kind:'bus'};
  const space=makeSpace(world,new Map([['v',c]]));
  const p={x:34,z:2,vehicle:'voet',yaw:0};
  assert.equal(space.contact(p,33.6,2)?.id,'v');
  c.small=true;
  assert.equal(space.contact(p,33.6,2),undefined);
});

test('la rueda golpea una vez y recupera la altura',()=>{
  const hit={depth:1};
  function cross(vehicle){
    const p={vehicle,speed:9}, step=suspension();
    let n=0;
    for(let i=0;i<4;i++) step(p,hit,.01,()=>n++);
    assert.equal(n,1);
    const y=step(p,null,.01,()=>{});
    assert.equal(step(p,null,.5,()=>{}),0);
    return {y,speed:p.speed};
  }
  const car=cross('auto'),bike=cross('motor');
  assert.ok(bike.speed<car.speed && car.speed<9 && bike.y>car.y && car.y>0);
  assert.equal(cross('fiets').speed,bike.speed);
});
test('turno de aseo, carga, aceleración y viento',()=>{
  const site={};
  assert.equal(bags(site,{day:2,hours:7}),true);
  site.collected=2;
  assert.equal(bags(site,{day:2,hours:7}),false);
  assert.equal(bags(site,{day:2,hours:20}),true);
  assert.equal(bags(site,{day:3,hours:11}),false);
  assert.ok(exhaust(31,1,2)>0);
  assert.equal(exhaust(67,1,2),0);
  assert.equal(exhaust(31,0,2),0);
  assert.equal(exhaust(31,1,0),0);
  const p={x:0,z:0,age:0}; drift(p,{wind:4,windDir:90},.5);
  assert.ok(p.x<0&&Math.abs(p.z)<.001);
});
test('cruce y desvío sin invadir el carril contiguo',()=>{
  assert.equal(yielding(1,1.8,.9),false);
  assert.equal(yielding(4,1.8,.9),true);
  assert.equal(yielding(1,.8,.9),true);
  assert.equal(dodge(0,.9,1),0);
  assert.ok(dodge(0,.4,2)>dodge(0,.9,2));
  assert.equal(dodge(9,.4,2),0);
});
test('dos radios, pared, abertura, días de fiesta y silencio',()=>{
  const p={x:0,z:0,yaw:0},home={x:3,z:0,dx:-1,dz:0,seed:1},clock={day:2,hours:12};
  const a=mix(home,p,clock);
  assert.ok(a.pan>0);
  assert.ok(a.cut>mix(home,{...p,x:6},clock).cut);
  assert.ok(a.gain>mix(home,{...p,x:-8},clock).gain);
  assert.equal(mix(home,{...p,x:-40},clock),null);
  for(const time of [{day:1,hours:12},{day:6,hours:12},{day:2,hours:20}]) {
    assert.equal(mix({...home,seed:45},p,clock),null);
    assert.ok(mix({...home,seed:45},p,time));
  }
  const param=()=>({setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(n){return n},disconnect(){},frequency:param(),gain:param(),pan:param(),start(){},stop(){}});
  const audio={currentTime:0,createGain:node,createOscillator:node,createStereoPanner:node,createBiquadFilter:node,destination:{}};
  const play=radios(audio);
  assert.equal(play([a,{...a,seed:2},{...a,seed:3}],1),2);
  assert.equal(play([a],0),0);
  assert.equal(play([],1),0);
});
