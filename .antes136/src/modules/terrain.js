import * as T from 'three';
import { contact } from '../gfx/contact.js';
import { coastline, benthos, landMesh, makeBed } from '../nature/coast.js';

import { waves, waterMaterial } from '../nature/sea.js';

export async function create(ctx) {
  const {world,scene} = ctx;
  const reef = await benthos(world), coast = coastline(world);
  if (ctx.quality === 'laag') contact(ctx.gfx);
  const land = landMesh(world,coast,ctx.gfx), wave = waves(ctx);
  const floor = new T.Mesh(new T.PlaneGeometry(50000,50000).rotateX(-Math.PI/2),
    new T.MeshLambertMaterial({color:0xcbb889}));
  floor.position.y = -3;
  floor.name = 'zeebodem';
  const { mat, sunlight, shine } = waterMaterial(ctx, wave, reef, coast.map);
  const sea = new T.Mesh(wave.g,mat);
  sea.name = 'zee'; sea.frustumCulled = false;
  scene.add(land,floor,sea);
  ctx.sea = {height:wave.height,focus:wave.focus,bed:makeBed(world,coast),floor,sunlight,shine};
  wave.update(0);
  return {land,sea,floor,seaHeight:wave.height,update:wave.update};
}
