// Banco aislado: no cambia la escena de San Andrés ni el paquete publicado.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { open } from './browser.mjs';
import { casos } from './rasante-qts.mjs';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { rasante } from './src/drive/rasante.js';
    export { comprobar } from './test/rasante-malla.mjs';
    export { abrirAlturas } from './src/teselas.js';
    export * as T from 'three';` },
  bundle: true, write: false, globalName: 'banco', format: 'iife', minify: true,
});
const ejemplos = await casos();
for (const mobile of [false, true]) {
  const { page, close, errors } = await open({ mobile });
  try {
    const vista = await page.context().browser().newPage({ viewport: page.viewportSize(), isMobile: mobile, hasTouch: mobile });
    await vista.route('**/perfil.html', route => route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#172335;color:white;font:16px sans-serif}aside{position:absolute;left:12px;top:10px}</style><aside></aside>' }));
    await vista.goto(new URL('perfil.html', page.url()).href);
    await vista.addScriptTag({ content: bundle.outputFiles[0].text });
    for (const [nombre, road] of ejemplos) {
      const resultado = await vista.evaluate(async ({ nombre, road }) => {
        const { rasante, abrirAlturas, T } = window.banco;
        const res = await fetch(`data/teselas/t${road.owner}.tesela`);
        const { altura } = await abrirAlturas(await res.arrayBuffer());
        const p = rasante(road, altura), o = p.puntos[0];
        const { mesh, error } = window.banco.comprobar(p);
        const scene = new T.Scene();
        scene.add(mesh);
        const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        gl.setSize(innerWidth, innerHeight);
        gl.setClearColor(0x172335);
        document.querySelector('canvas')?.remove();
        document.body.append(gl.domElement);
        const { center, radius } = mesh.geometry.boundingSphere;
        const w = innerWidth / innerHeight, h = 1.35 * radius / Math.min(1, w);
        const cam = new T.OrthographicCamera(-h*w, h*w, h, -h, 0.1, 10*h);
        cam.position.copy(center).add(new T.Vector3(0, 3*h, h));
        cam.lookAt(center);
        const marca = new T.ArrowHelper(new T.Vector3(0,0,-1), new T.Vector3(), radius * 0.22, 0xffc749, radius * 0.14, radius * 0.1);
        scene.add(marca);
        const a = p.pose(p.largo * 0.55);
        marca.position.set(a.x-o.x, a.y-o.y+0.5, a.z-o.z);
        marca.setDirection(new T.Vector3(-Math.sin(a.yaw), a.pendiente, -Math.cos(a.yaw)).normalize());
        document.querySelector('aside').textContent = `Prueba de rasante: ${nombre} · OSM ${road.id}`;
        gl.render(scene, cam);
        const triangles = gl.info.render.triangles;
        gl.dispose();
        return { error, triangles };
      }, { nombre, road: { ...road, id: String(road.id) } });
      assert.ok(resultado.error < 0.001 && resultado.triangles > 0);
      await vista.screenshot({ path: `dist/schermen/rasante-${road.id}-${mobile ? 'movil' : 'pc'}.png` });
    }
    assert.deepEqual(errors, []);
  } finally { await close(); }
}
