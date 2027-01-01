import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, restore } from '../src/game/state.js';
import { breakfast } from '../src/interiors/dialogue.js';
import { dorm, book } from '../src/interiors/stay.js';
import { score, nextSeed, settle, decide, recovery, duration } from '../src/interiors/dormitory.js';

const clock = {day:2,hours:22};
const reload = s => restore(JSON.parse(JSON.stringify(s)));
test('Ocho voces, combinaciones y pistas reproducibles', () => {
  const all = new Set(), mixes = new Set();
  for(let seed=1;seed<80;seed++) {
    const events = score(seed,'');
    assert.deepEqual(events,score(seed,''));
    assert.notDeepEqual(score(nextSeed(seed,{seed}),'').map(e=>e.kind),events.map(e=>e.kind));
    const kinds = new Set(events.map(e=>e.kind));
    assert.ok(kinds.size>=6);
    mixes.add([...kinds].sort().join());
    for (const e of events) {
      all.add(e.kind);
      assert.ok(e.at<duration && e.source.length===3);
    }
    assert.equal(new Set(events.map(e=>e.id)).size,events.length);
    assert.deepEqual(score(seed,'alarm').filter(e=>e.kind==='alarm').map(e=>e.hour),['05:00','05:05','05:10']);
    assert.ok(!score(seed,'strips').some(e=>e.kind==='snore'));
  }
  assert.equal(all.size,8);
  assert.ok(mixes.size>3);
  assert.ok(recovery({plugs:true})>recovery({}));
});
test('Descanso atómico, desayuno pendiente, rectificación y segunda reserva', () => {
  for(const [choice,next] of [['talk','strips'],['joke','move'],['gossip','alarm'],['quiet','']]) {
    let s=fresh(); s.energy=90;
    assert.ok(book(s,dorm,clock,'uno'));
    const run={key:'uno',seed:7,effect:'',plugs:true};
    assert.ok(!settle(s,{...clock,day:3,hours:11},run));
    assert.ok(settle(s,clock,run));
    assert.ok(s.energy>90 && s.energy<100);
    s=reload(s);
    assert.equal(s.returnTo,dorm.id);
    assert.ok(!settle(s,clock,run));
    assert.ok(decide(s,'uno',choice));
    assert.ok(!decide(s,'uno','talk'));
    s=reload(s);
    assert.equal(s.dorm.next,next);
    const following=score(2,s.dorm.next);
    if(choice==='talk') assert.ok(!following.some(e=>e.kind==='snore'));
    if(choice==='joke') assert.notDeepEqual(following.find(e=>e.kind==='bunk').source,score(2,'').find(e=>e.kind==='bunk').source);
    if(choice==='gossip') assert.equal(following.filter(e=>e.kind==='alarm').length,3);
    if(choice==='gossip') {
      assert.ok(decide(s,'uno','sorry'));
      assert.equal(reload(s).dorm.next,'');
    }
    s.stay=null; book(s,dorm,clock,'dos');
    assert.ok(!settle(s,clock,run));
    const before=structuredClone(s);
    for(const c of [clock,{day:3,hours:6}]) assert.ok(!settle(s,c,{...run,key:'dos',skip:true}));
    assert.deepEqual(s,before);
    s.stay=null;
    const tomorrow={day:3,hours:22};
    book(s,dorm,tomorrow,'tres');
    assert.ok(settle(s,tomorrow,{key:'tres',seed:2,skip:true}));
    assert.equal(s.energy,before.energy+(100-before.energy)*recovery({})/100);
    assert.doesNotMatch(breakfast(reload(s).dorm,(_,es)=>es),/Pista entre/);
  }
});
test('Sin semilla anterior no se altera el sorteo',()=>{
  assert.equal(nextSeed(0,{}),0);
  assert.equal(nextSeed(0,null),0);
});
