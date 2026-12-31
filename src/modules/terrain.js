import * as THREE from 'three';

const PAL = { grond: [[0, 0, 0, 0], [109, 158, 92, 255], [247, 229, 184, 255]], rif: [[12, 86, 137, 255], [61, 211, 210, 255], [15, 139, 163, 255], [23, 167, 159, 255], [24, 116, 156, 255], [46, 190, 198, 255], [40, 161, 171, 255]] };
async function classTexture(url, pal) {
  const img = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' });
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) d.data.set(pal[d.data[i]] ?? pal[0], i);
  const t = new THREE.DataTexture(d.data, c.width, c.height);
  t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export async function create({ scene, world }) {
  const [ground, reef] = await Promise.all([classTexture(world.base + 'grond.png', PAL.grond), classTexture(world.base + 'rif.png', PAL.rif)]);
  const g = new THREE.PlaneGeometry(12288, 16384, 384, 512).rotateX(-Math.PI / 2);
  for (let i = 0; i < world.raw.length; i++) g.attributes.position.setY(i, world.raw[i] / 10);
  g.computeVertexNormals();
  const land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: ground, alphaTest: 0.5 })); land.name = 'land';
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: reef })); sea.name = 'zee';
  scene.add(land, sea);
  return { land, sea };
}
