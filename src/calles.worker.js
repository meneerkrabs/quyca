import { unpackWorld } from './world.js';
import { decodePlants } from './plantas.js';
import { randomSource } from './nature/forest.js';
import { place } from './props/place.js';

self.onmessage = ({ data: { files, bytes, lamps, reserved } }) => {
  const world = unpackWorld(files);
  const trunks = decodePlants(bytes, world, randomSource(), reserved).filter((p) => p.r);
  self.postMessage(place(world, trunks, lamps, reserved));
};
