// Prueba nacional sin red externa. Recibe los directorios de las versiones ya verificadas.
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const [mapa, edificios, lugares, fotos, vias] = process.argv.slice(2);
const ciudades = [
  'Bogotá',
  'Medellín',
  'Barranquilla',
  'Pereira',
  'Pasto',
  'Cali',
  'Cartagena',
  'Armenia',
  'Villavicencio',
  'Tunja',
  'Bucaramanga',
  'Ibagué',
  'Manizales',
  'Neiva',
  'Popayán',
  'Montería',
  'Valledupar',
  'Santa Marta',
  'Inírida',
  'Bahía Solano (Mutis)',
  'Leticia',
  'Quibdó',
  'Florencia',
  'Buenaventura',
  'Cúcuta',
  'Barichara',
  'Guapi',
  'Cajicá',
];
const formatos = [
  'tienda',
  'corrientazo',
  'hotel',
  'templo',
  'gasolinera',
  'hipermercado',
  'supermercado',
  'descuento',
  'cadena',
  'hostal',
  'museo',
  'farmacia',
  'escuela',
  'hospital',
  'estadio',
  'panadería',
  'café',
  'ropa',
  'ferretería',
  'electrónica',
  'papelería',
  'peluquería',
  'repuestos',
  'muebles',
  'carnicería',
  'fruver',
  'droguería',
  'comercio',
];
const candidatos = new Map();
const indice = JSON.parse(readFileSync(resolve(lugares, 'indice.json')));
for (const t of Object.values(indice.teselas))
  if (t) {
    for (const l of JSON.parse(readFileSync(resolve(lugares, t.archivo)))) {
      if (!l.puerta || l.soloBusqueda || l.estado !== 'registrado' || !formatos.includes(l.formato)) continue;
      const ciudad = ciudades.find(
        (c) =>
          l.municipio === c ||
          l.municipio.startsWith(c + ',') ||
          (l.municipio === 'Bogotá Distrito Capital - Municipio' && c === 'Bogotá') ||
          (l.municipio === 'Cartagena de Indias' && c === 'Cartagena'),
      );
      if (!ciudad) continue;
      if (!candidatos.has(ciudad)) candidatos.set(ciudad, []);
      candidatos.get(ciudad).push(l);
    }
  }
const s = await serve(0, '/quyca/');
const browser = await chromium.launch({
  channel: process.env.CANAL === 'shell' ? undefined : process.env.CANAL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-mock-keychain', '--enable-precise-memory-info'],
});
const errores = [];
try {
  for (const mobile of process.env.GALERIA === '1280' ? [false] : [true, false]) {
    const ancho = mobile ? 390 : 1280;
    const page = await browser.newPage({
      viewport: { width: ancho, height: mobile ? 844 : 720 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const dir = resolve(fotos, String(ancho));
    mkdirSync(dir, { recursive: true });
    const vistos = new Set();
    const cdp = await page.context().newCDPSession(page);
    const recolectar = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      return page.evaluate(() => performance.memory.usedJSHeapSize);
    };
    page.on('pageerror', (e) => {
      errores.push(e.message);
      console.log(e.message);
    });
    await page.route(
      (u) => u.pathname.startsWith('/fuente/'),
      async (r) => {
        const [clave, ...partes] = new URL(r.request().url()).pathname.split('/fuente/')[1].split('/');
        const base = { mapa, edificios, lugares, vias }[clave];
        assert.ok(base && partes.every((p) => /^[\w.-]+$/.test(p) && p !== '..'));
        await r.fulfill({ path: resolve(base, ...partes) }).catch(() => {});
      },
    );
    const url =
      s.url +
      '?test&lugar=continuar&nivel=laag&mapa=/fuente/mapa/&edificios=/fuente/edificios/&lugares=/fuente/lugares/' +
      (vias ? '&vias=/fuente/vias/' : '');
    await page.goto(s.url + '?test&lugar=bogota');
    const galeria = !!process.env.GALERIA;
    const estaciones = new Set(
      process.env.ESTACIONES ? JSON.parse(readFileSync(process.env.ESTACIONES)) : [],
    );
    const seleccion = galeria
      ? ciudades
      : (process.env.MUNICIPIOS?.split(';') ?? ciudades.slice(0, mobile ? ciudades.length : 10));
    const completas = new Set();
    for (const ciudad of seleccion) {
      let visitas = 0;
      const locales = candidatos.get(ciudad) ?? [];
      const lista = [];
      for (const f of process.env.MUNICIPIOS ? formatos.slice(0, 5) : formatos) {
        if (galeria && (vistos.has(f) || ciudades.indexOf(ciudad) < formatos.indexOf(f) % 7)) continue;
        if ((!mobile || formatos.indexOf(f) >= 5) && vistos.has(f) && lista.length) continue;
        const opciones = locales.filter((l) => l.formato === f && +l.edificio.split(':')[1] < 1000000);
        const puntaje = (l) =>
          Number(!l.nombre) * 1000 +
          Number(l.formato === 'templo' && !l.cristiano) * 500 +
          Math.abs(l.area - 155) +
          Math.max(0, 9 - Math.hypot(l.puerta[0] - l.puerta[3], l.puerta[1] - l.puerta[4])) * 50;
        opciones.sort((a, b) => puntaje(a) - puntaje(b));
        if (galeria && f === 'gasolinera' && estaciones.size) {
          if (!opciones.some((l) => estaciones.has(l.id))) continue;
          opciones.sort((a, b) => Number(estaciones.has(b.id)) - Number(estaciones.has(a.id)));
        }
        if (!opciones.length) continue;
        const centro = lista[0] ?? opciones.find((l) => l.nombre) ?? opciones[0];
        const distancia = (l) => Math.hypot(centro.x - l.x, centro.z - l.z);
        const candidato = galeria ? opciones[0] : opciones.sort((a, b) => distancia(a) - distancia(b));
        // La prueba de la tecla F necesita un ultramarinos sin otra puerta superpuesta.
        if (!galeria && ciudad === 'Bogotá' && f === 'tienda')
          candidato.sort((a, b) => Number(b.id === 'n5239638842') - Number(a.id === 'n5239638842'));
        lista.push(galeria ? candidato : candidato[0]);
        if (galeria) lista.push(...opciones.slice(1, 5));
        if (!galeria && formatos.indexOf(f) < 5) lista.push(...candidato.slice(1, 4));
      }
      if (galeria && !lista.length) continue;
      if (!lista.length) {
        console.log('Sin muestra', ciudad);
        continue;
      }
      let primer = true;
      const visitados = new Set();
      for (const l of lista) {
        if (visitados.has(l.formato)) continue;
        const [x, z, yaw, a, b] = l.puerta;
        if (
          primer ||
          !(await page.evaluate(
            ({ x, z }) =>
              quyca.ctx.world.listo(x, z) && Math.hypot(x - quyca.ctx.player.x, z - quyca.ctx.player.z) < 140,
            { x, z },
          ))
        ) {
          await page.goto(new URL('/fuente/lugares/pistas.json', s.url).href);
          await page.evaluate(
            (pos) => localStorage.setItem('quyca.test.game.continente', JSON.stringify(pos)),
            { x: a, z: b, yaw },
          );
          await page.goto(url);
          await page.waitForFunction(() => window.quyca?.frames > 4, null, { timeout: 60000 });
        }
        await page.waitForFunction(
          (id) => [...quyca.ctx.lugares.capa.datos.values()].some((t) => t.lista?.some((l) => l.id === id)),
          l.id,
          { timeout: 20000 },
        );
        await page.evaluate(
          ({ x, z, yaw }) => {
            const { player: p, bus } = quyca.ctx;
            p.mode = p.vehicle = 'voet';
            const libre = quyca.ctx.world.space.free({ x, z, yaw, vehicle: 'voet' });
            if (libre) Object.assign(p, { x, z, yaw, y: quyca.ctx.world.space.ground(x, z), speed: 0 });
            else bus.emit('teleport', { x, z, yaw });
          },
          { x, z, yaw },
        );
        await page.waitForTimeout(420);
        const heap = await recolectar();
        const info = await page.evaluate((heap) => ({ ...quyca.info, heap }), heap);
        if (mobile) assert.ok(info.calls <= 120 && heap < 250e6, JSON.stringify(info));
        if (!vistos.has(l.formato) || primer) {
          const foto = await page.evaluate(
            ({ id, mobile, galeriaActiva }) => {
              const ctx = quyca.ctx,
                l = ctx.lugares.visibles().find((v) => v.id === id);
              if (!l?.frente) return false;
              if (galeriaActiva && l.formato === 'gasolinera' && !l.isla) return false;
              const { x, z, yaw, ancho } = l.frente;
              const u = Math.sin(yaw),
                v = Math.cos(yaw),
                d = Math.min(
                  Math.max(3.3, ancho * (mobile ? 1.76 : 0.87)),
                  Math.hypot(x - l.puerta[3], z - l.puerta[4]) + 1,
                );
              let px = x,
                pz = z;
              for (let i = 0.25; i <= d; i += 0.25) {
                if (!ctx.world.space.free({ x: x + u * i, z: z + v * i, yaw, vehicle: 'voet' })) break;
                px = x + u * i;
                pz = z + v * i;
              }
              const suelo = ctx.world.space.ground(x, z);
              if (
                galeriaActiva &&
                (Math.hypot(px - x, pz - z) < 1.95 || Math.abs(ctx.world.space.ground(px, pz) - suelo) > 0.6)
              )
                return false;
              ctx.paused = true;
              ctx.camera.fov = mobile ? 92 : 69;
              ctx.camera.updateProjectionMatrix();
              ctx.camera.position.set(px, ctx.world.space.ground(px, pz) + 1.65, pz);
              ctx.camera.lookAt(
                x - u * 1.2,
                ctx.world.space.ground(x, z) + (['templo', 'estadio'].includes(l.formato) ? 4.75 : 2.05),
                z - v * 1.2,
              );
              return true;
            },
            { id: l.id, mobile, galeriaActiva: galeria },
          );
          if (!foto && galeria) continue;
          if (foto) {
            await page.waitForTimeout(100);
            await page.screenshot({ path: resolve(dir, 'frente-' + l.formato + '.jpg') });
            await page.evaluate(() => {
              quyca.ctx.paused = false;
              quyca.ctx.camera.fov = 60;
              quyca.ctx.camera.updateProjectionMatrix();
            });
            await page.waitForTimeout(270);
          }
        }
        if (primer) await page.screenshot({ path: resolve(dir, ciudad + '.jpg') });
        const inicio = performance.now();
        const ok = await page.evaluate((id) => {
          const v = quyca.ctx.lugares;
          const l = [...v.capa.datos.values()].flatMap((t) => t.lista ?? []).find((l) => l.id === id);
          return v.entrar(l);
        }, l.id);
        if (!ok) {
          console.log('Sin acceso', ciudad, l.formato, l.id);
          continue;
        }
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        );
        const ms = Math.round(performance.now() - inicio);
        if (!vistos.has(l.formato))
          await page.screenshot({ path: resolve(dir, 'sala-' + l.formato + '.jpg') });
        const interior = await page.evaluate(() => quyca.info.calls);
        if (mobile) assert.ok(interior <= 120);
        if (!vistos.has(l.formato)) {
          const antes = await page.evaluate(() => quyca.ctx.lugares.pose.z);
          await page.keyboard.down('w');
          await page.waitForTimeout(180);
          await page.keyboard.up('w');
          assert.ok((await page.evaluate(() => quyca.ctx.lugares.pose.z)) < antes);
        }
        visitados.add(l.formato);
        vistos.add(l.formato);
        if (formatos.slice(0, 5).includes(l.formato)) visitas++;
        primer = false;
        await page.keyboard.press('Escape');
        assert.ok(await page.evaluate(() => !quyca.ctx.lugares.dentro && !quyca.ctx.player.busy));
        assert.ok(ms < 1000, `${l.id}: ${ms} ms`);
        console.log(JSON.stringify({ ancho, ciudad, tipo: l.formato, id: l.id, ms, interior, ...info }));
        if (!galeria && ciudad === 'Bogotá' && l.formato === 'tienda') {
          const antes = await recolectar();
          for (let k = 0; k < 12; k++) {
            await page.keyboard.press('f');
            await page.waitForFunction(() => quyca.ctx.lugares.dentro);
            if (!k) {
              await page.context().setOffline(true);
              await page
                .locator('.co-bar button')
                .filter({ hasText: /Water kopen|Comprar agua/ })
                .click();
              assert.equal(
                await page.evaluate(
                  () => quyca.ctx.lugares.estado.found.filter((f) => f.kind === 'Mercado:agua').length,
                ),
                1,
              );
            }
            await page.keyboard.press('Escape');
            if (!k) await page.context().setOffline(false);
            await page.waitForFunction(() => !quyca.ctx.lugares.dentro);
            await page.waitForTimeout(250);
          }
          const despues = await recolectar();
          console.log('Ciclos', ancho, antes, despues);
          assert.ok(despues - antes < 8000000);
          const resultado = await page.evaluate(() => quyca.ctx.lugares.consultar('D1 bogota'));
          assert.ok(resultado.some((l) => l.nombre === 'D1'));
        }
      }
      if (visitas === 5) completas.add(ciudad);
      if (
        !galeria &&
        !process.env.MUNICIPIOS &&
        mobile &&
        completas.size >= 20 &&
        vistos.size === formatos.length &&
        ciudad !== 'Inírida'
      )
        break;
    }
    if (mobile && !galeria) assert.ok(completas.size >= (process.env.MUNICIPIOS ? seleccion.length : 20));
    if (!process.env.MUNICIPIOS) assert.equal(vistos.size, formatos.length);
    await page.close();
  }
  assert.deepEqual(errores, []);
} finally {
  s.close();
  await browser.close();
}
