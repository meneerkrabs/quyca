import * as THREE from 'three';
// Tijdelijk: gewone blokken. De bouwmodule vervangt dit.
export function create({ scene, world }) {
  const pos = [];
  for (const { levels, ring } of world.buildings) {
    const base = Math.min(...ring.map((p) => world.height(...p))) - 1, top = Math.max(...ring.map((p) => world.height(...p))) + 3.2 * (levels || 1);
    for (let i = 0; i < ring.length; i++) { const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length]; pos.push(a, base, b, c, base, d, c, top, d, c, top, d, a, top, b, a, base, b); }
    for (const f of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(...p)), [])) for (const k of f) pos.push(ring[k][0], top, ring[k][1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xf2dfbf, side: THREE.DoubleSide })));
  return {};
}
