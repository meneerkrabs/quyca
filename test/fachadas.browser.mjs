import assert from 'node:assert/strict';
import { open } from './browser.mjs';

for (const mobile of [true, false]) {
  const nivel = mobile ? 'medio' : 'escritorio';
  const { page, close, errors } = await open({
    mobile,
    query: `test&hora=12&nivel=${nivel}&lugar=4.5957368355798,-74.072049211787`,
  });
  try {
    await page.waitForFunction((movil) => {
      const { world, scene } = quyca.ctx;
      let listo = false;
      scene.traverse((m) => {
        if (
          m.material?.name === 'Pañete de la Carrera 3' &&
          m.material.isMeshStandardMaterial &&
          m.geometry.attributes.uv &&
          (movil || (m.material.normalMap?.image && m.material.map?.image && m.material.roughnessMap?.image))
        )
          listo = true;
      });
      return listo && world.buildings.some((b) => b.id === 40531);
    }, mobile);
    const datos = await page.evaluate(() => {
      const { world, scene, dynamic } = quyca.ctx;
      const b = world.buildings.find((b) => b.id === 40531);
      const [a, c] = b.ring
        .toSorted((p, q) => p[0] - q[0])
        .slice(0, 2)
        .sort((p, q) => q[1] - p[1]);
      const longitud = Math.hypot(c[0] - a[0], c[1] - a[1]),
        u = (c[0] - a[0]) / longitud,
        v = (c[1] - a[1]) / longitud;
      const p = {
        x: a[0] + 0.875 * longitud * u + 0.6 * v,
        z: a[1] + 0.875 * longitud * v - 0.6 * u,
        yaw: 0,
        vehicle: 'voet',
      };
      const vida = [...dynamic].filter(([id]) => String(id).startsWith('life:'));
      let libre, choque;
      try {
        for (const [id] of vida) dynamic.delete(id);
        libre = world.space.free(p) && !world.space.move({ ...p }, -u * 3, -v * 3);
        choque = world.space.move(p, -v * 1.5, u * 1.5)?.kind;
      } finally {
        for (const [id, valor] of vida) dynamic.set(id, valor);
      }
      const recursos = new Set();
      scene.traverse((m) => {
        if (m.material?.name !== 'Pañete de la Carrera 3') return;
        const mat = m.material;
        for (const r of [m.geometry, mat, mat.normalMap, mat.map, mat.roughnessMap]) if (r) recursos.add(r);
      });
      const cantidad = recursos.size;
      for (const r of recursos) r.addEventListener('dispose', () => recursos.delete(r));
      const info = quyca.info;
      const texturas = performance
        .getEntriesByType('resource')
        .filter((e) => e.name.includes('/bogota/') && e.name.endsWith('.webp')).length;
      quyca.ctx.renderer.setAnimationLoop(null);
      quyca.gestor.dispose();
      return { libre, choque, cantidad, pendientes: recursos.size, texturas, ...info };
    });
    console.log(nivel, datos);
    assert.ok(datos.libre);
    assert.equal(datos.choque, 'building');
    assert.ok(datos.cantidad >= 2);
    assert.equal(datos.pendientes, 0);
    assert.equal(datos.texturas, mobile ? 0 : 3);
    if (mobile) assert.ok(datos.calls <= 120 && datos.triangles <= 600000 && datos.bytes <= 215e6);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
}
