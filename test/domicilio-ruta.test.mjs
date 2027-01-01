import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadWorld} from '../src/world.js';
import {makeContext} from '../src/context.js';
import {controller} from '../src/drive/control.js';
import {distance} from '../src/game/map.js';
import {restaurant} from '../src/interiors/rules.js';
import {near,dropOff} from '../src/game/domicilio.js';

test('recorrido desde la cocina hasta Puesto Nube por la red de calles de San Andrés',async()=>{
  const world=await loadWorld(undefined,{},undefined,async file=>new Response(await readFile(file)));
  const ctx=makeContext(world), drive=ctx.drive=controller(ctx), p=ctx.player;
  const [x,z]=restaurant.puerta;
  const start=drive.space.nearest({x,z,vehicle:'golfkar'});
  // Solo la salida se fija en la vía frente al local. Sin tráfico ni saltos de posición.
  ctx.bus.emit('vehicle',{vehicle:'golfkar'});
  ctx.bus.emit('teleport',start);
  assert.ok(near(p,{x,z}));
  assert.ok(drive.auto.start(dropOff));
  let meters=0;
  for(let i=0;i<4000 && drive.auto.active;i++) {
    const before={x:p.x,z:p.z};drive.update(.05);
    const step=distance(p,before);assert.ok(step<2);meters+=step;
  }
  console.log({meters,x:p.x,z:p.z,speed:p.speed});
  assert.ok(meters>400 && near(p,dropOff) && !drive.auto.active);
});
