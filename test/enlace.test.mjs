import test from 'node:test';
import assert from 'node:assert/strict';
import { board, sample, reference } from '../src/net/enlace.js';
import { valid } from '../src/net/protocol.js';

const t = 1800000000000;
test('Tunal: el canal no acepta extensiones ni texto libre', () => {
  for (const type of ['tunal:offer:0123456789abcdef','tunal:show:0123456789abcdef','tunal:yes:0123456789abcdef']) {
    assert.ok(valid(['m',type,sample(t)]));
    assert.ok(!valid(['m',type,[...sample(t),'extra']]));
    assert.ok(!valid(['m',type,sample(t).with(3,'otra')]));
  }
  assert.ok(!valid(['m','tunal:clear',1]));
  assert.ok(!valid(['m','tunal:other',null]));
  assert.ok(!valid(['m','tunal:offer',sample(t)]));
  assert.ok(!valid(['m','tunal:time:0123456789abcdef','123']));
  assert.ok(valid(['m','tunal:ping:01234567',null]));
});
test('Tunal: desfase y latencia asimétrica sin descontar el tiempo de espera', () => {
  for (const offset of [-3000,3000]) {
    const ref = reference(t,5000+offset,5100+offset);
    const a = sample(ref.source(5200+offset));
    const host = board(), guest = board();
    assert.ok(host.receive(a,t+200));
    assert.ok(guest.receive(a,ref.now(47200+offset)));
    assert.equal(guest.read(ref.now(47200+offset)).age,42);
    assert.equal(guest.read(ref.now(95200+offset)),null);
  }
});
test('Tunal: solo seis campos, fuente original y vencimiento estricto', () => {
  const b = board(), a = sample(t);
  for (const bad of [null, {}, [...a, 'extra'], ...[2,'otra','otra','otro',t-1,t+1].map((x,i) => a.with(i,x)),
    a.with(4,Infinity), a.with(5,'0'), a.with(4,t+3600000)]) assert.equal(b.receive(bad,t),false);
  assert.equal(b.receive(a,t+40000),true);
  assert.equal(b.read(t+45000).age,45);
  assert.equal(b.receive(sample(t-1),t+50000),false);
  assert.equal(b.receive(a,t+51000),false);
  assert.equal(b.read(t+89999).age,89);
  assert.equal(b.read(t+90000),null);
  assert.equal(b.read(t),null);
  assert.equal(board().receive(a,t+90000),false);
});
test('Tunal: al perder el enlace no se recupera una entrega anterior', () => {
  const b = board();
  b.receive(sample(t),t);
  b.clear(t+100);
  assert.equal(b.read(t+101),null);
  assert.equal(b.receive(sample(t+50),t+200),false);
  assert.equal(b.receive(sample(t+201),t+201),true);
});
