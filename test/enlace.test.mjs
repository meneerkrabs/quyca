import test from 'node:test';
import assert from 'node:assert/strict';
import { board, sample } from '../src/net/enlace.js';
import { valid } from '../src/net/protocol.js';

const t = 1800000000000;
test('Tunal: el canal no acepta extensiones ni texto libre', () => {
  for (const type of ['tunal:offer','tunal:show']) {
    assert.ok(valid(['m',type,sample(t)]));
    assert.ok(!valid(['m',type,[...sample(t),'extra']]));
    assert.ok(!valid(['m',type,sample(t).with(3,'otra')]));
  }
  assert.ok(!valid(['m','tunal:clear',1]));
  assert.ok(!valid(['m','tunal:other',null]));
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
