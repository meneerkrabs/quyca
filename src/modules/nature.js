import * as THREE from 'three';
// Tijdelijk: vast daglicht. De natuurmodule vervangt dit.
export function create({ scene }) {
  scene.background = new THREE.Color(0x9fdef0);
  const sun = new THREE.DirectionalLight(0xfff3cd, 2); sun.position.set(-3, 5, 2);
  scene.add(new THREE.HemisphereLight(0xfff9e8, 0x96bbce, 1.9), sun);
  return {};
}
