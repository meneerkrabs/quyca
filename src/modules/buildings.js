import * as T from 'three';
import { describeBuildings } from '../buildings/style.js';
import { makeBlock, streetFronts } from '../buildings/block.js';
import { facade, signAtlas } from '../buildings/material.js';

export function create({ world, scene, player, quality, clock }) {
  const styles = describeBuildings(world), heights = new Float32Array(styles.length);
  streetFronts(styles,world.roads,world.height,world.STEP);
  const low = quality === 'laag', night = { value:0 }, close = facade(night);
  const far = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
  const atlas = signAtlas(styles.filter(s => s.signs.length).length);
  // Split busy mobile cells only; sparse districts keep their 480 m batches.
  const blocks = new Map(), density = new Map();
  const cell = s => Math.floor(s.x/480)*1000+Math.floor(s.z/480);
  for (const s of styles) density.set(cell(s),(density.get(cell(s)) || 0)+1);
  for (const s of styles) {
    heights[s.id] = s.levels*(s.kind === 'shed' ? 2.35 : 3.3) + s.rise;
    const size = low && density.get(cell(s)) > 240 ? 240 : 480;
    const x = Math.floor(s.x/size)*size, z = Math.floor(s.z/size)*size, key = x*1e5+z;
    if (!blocks.has(key)) blocks.set(key,{ x,z,size,items:[] });
    blocks.get(key).items.push(s);
  }
  for (const b of blocks.values()) {
    b.near = new T.Mesh(makeBlock(b.items,true,atlas.add),close);
    b.far = new T.Mesh(makeBlock(b.items,false),far);
    b.near.userData.static = b.far.userData.static = true;
    scene.add(b.near,b.far);
  }
  scene.add(atlas.mesh());
  function update() {
    night.value = T.MathUtils.smoothstep(Math.abs(clock.hours-12),5.7,6.7);
    for (const b of blocks.values()) {
      const dx = Math.max(0,b.x-player.x,player.x-b.x-b.size);
      const dz = Math.max(0,b.z-player.z,player.z-b.z-b.size);
      const d = dx*dx+dz*dz;
      b.near.visible = d < (low ? 110 : 205)**2;
      b.far.visible = !b.near.visible && d < (low ? 690 : 1800)**2;
    }
  }
  update();
  return { update, heights, styleOf: id => styles[id] };
}