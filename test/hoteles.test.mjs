import assert from 'node:assert/strict';
import test from 'node:test';
import { fresh, restore } from '../src/game/state.js';
import { hotels, book, validStay, expired } from '../src/interiors/stay.js';

test('Reserva única, partida anterior, vencimiento y medianoche', () => {
  const old = {...fresh(),story:2,home:true,cash:74000};
  delete old.stay;
  delete old.returnTo;
  const s = restore(old), clock = { day:3,hours:23.99 };
  assert.equal(s.story,2);
  assert.ok(s.home);
  assert.equal(s.stay,null);
  const hotel = hotels[0];
  assert.ok(book(s,hotel,clock,'a'));
  const next = restore(JSON.parse(JSON.stringify(s)));
  assert.ok(!book(next,hotel,clock,'b'));
  assert.equal(next.cash,74000-hotel.price);
  assert.ok(validStay(next.stay,hotel,{day:4,hours:10+59/60}));
  assert.ok(expired(next.stay,{day:4,hours:11}));
  assert.ok(!validStay(next.stay,hotels[1],clock));
  next.stay = null;
  assert.ok(!book(next,hotel,clock,'a'));
  next.cash = 0;
  assert.ok(!book(next,hotel,clock,'b'));
});
