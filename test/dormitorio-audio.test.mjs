import test from 'node:test';
import assert from 'node:assert/strict';
import { sounds } from '../src/interiors/sounds.js';
import { score } from '../src/interiors/dormitory.js';
import { caption, breakfast } from '../src/interiors/dialogue.js';

test('AudioContext estricto: fuentes, oyente, tapones, silencio y limpieza',()=>{
  const positions=[], starts=[], listener=[];
  let stopped=0, closed=false;
  const node={connect(){},disconnect(){}}, filter={...node,frequency:{}}, volume={...node,gain:{}};
  const ac={destination:{},sampleRate:12000,listener:{setPosition(...p){listener.push(p);},setOrientation(){}},
    createGain:()=>volume, createBiquadFilter:()=>filter,
    createBuffer(channels,n){
      const samples=new Float32Array(n);
      return {getChannelData:()=>samples};
    },
    createBufferSource:()=>({...node,start(){starts.push(this.buffer.getChannelData(0));},stop(){stopped++;}}),
    createPanner:()=>({...node,setPosition(...p){positions.push(p);}}),close(){closed=true;}};
  const signals=[];
  const api=sounds(ac,signal=>signals.push(signal)), camera={position:{x:1,y:1.6,z:-1},rotation:{x:0,y:0}};
  api.adjust({}); const gain=volume.gain.value, hz=filter.frequency.value;
  api.adjust({plugs:true});
  assert.ok(volume.gain.value<gain && filter.frequency.value<hz);
  const events=new Map();
  for(let n=0;n<40;n++) for(const e of score(n,'')) events.set(e.kind,e);
  for(const e of events.values()) {
    ac.currentTime=e.at+1;
    api.play(e,camera,true);
    assert.deepEqual(signals.at(-1),{id:e.id,kind:e.kind,time:ac.currentTime,output:volume});
    assert.deepEqual(positions.at(-1),e.source);
    assert.deepEqual(listener.at(-1),[1,1.6,-1]);
    assert.ok(starts.at(-1).some(v=>v>.01));
    assert.ok(starts.at(-1).every(Number.isFinite));
  }
  assert.equal(new Set(starts.map(s=>s.reduce((sum,v)=>sum+Math.abs(v),0))).size,8);
  assert.ok(starts[[...events.keys()].indexOf('bunk')].slice(2.2*ac.sampleRate).every(v=>!v));
  const es=(_,text)=>text;
  assert.match(caption(events.get('bunk'),es,true),/somos ocho aquí/);
  assert.doesNotMatch(caption(events.get('bunk'),es,false),/cobija|respiración|somos ocho/);
  assert.match(breakfast({seed:0,choice:'gossip'},es),/Yo no fui/);
  assert.doesNotMatch(breakfast({seed:1,choice:'gossip'},es),/Yo no fui/);
  api.adjust({},false); assert.equal(volume.gain.value,0);
  api.close(); assert.ok(closed); assert.equal(stopped,8);
});
