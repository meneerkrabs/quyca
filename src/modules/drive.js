import * as THREE from 'three';
// Tijdelijk: eenvoudig vrij rijden met de pijltjes. De rijmodule vervangt dit.
export function create({ scene, camera, world, player, input }) {
  const car = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 2.8), new THREE.MeshLambertMaterial({ color: 0xffa820 }));
  scene.add(car);
  const keys = {}; addEventListener('keydown', (e) => (keys[e.code] = 1)); addEventListener('keyup', (e) => delete keys[e.code]);
  return { update(dt) {
    input.throttle = (keys.ArrowUp ?? 0) - (keys.ArrowDown ?? 0); input.steer = (keys.ArrowRight ?? 0) - (keys.ArrowLeft ?? 0);
    player.speed += (input.throttle * 12 - player.speed) * Math.min(1, dt * 1.5);
    player.yaw -= input.steer * dt * Math.min(1, Math.abs(player.speed) / 4) * Math.sign(player.speed);
    player.x -= Math.sin(player.yaw) * player.speed * dt; player.z -= Math.cos(player.yaw) * player.speed * dt; player.y = world.height(player.x, player.z);
    car.position.set(player.x, player.y + 0.8, player.z); car.rotation.y = player.yaw;
    camera.position.set(player.x + Math.sin(player.yaw) * 9, player.y + 4.5, player.z + Math.cos(player.yaw) * 9); camera.lookAt(player.x, player.y + 1.4, player.z);
  } };
}
