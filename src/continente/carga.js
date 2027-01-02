import { oscuridad, ocupacion } from '../noche.js';
import { iluminar } from '../noche.js';
import { firme } from './arboleda.js';
import { arbolado } from './arbolado.js';
import { centro, parque } from './parque.js';
import { vistaParque } from './parque-vista.js';
import { profiles } from '../drive/physics.js';
import { permitido } from './capas.js';
import * as T from 'three';
import { facade } from '../buildings/material.js';
import { ancho, alto, relieve } from './datos.js';
import { W, H, N, clave, idEn, origen } from './mundo.js';

export function geometria(l) {
  const g = new T.BufferGeometry();
  g.setIndex(new T.BufferAttribute(l.index, 1));
  g.setAttribute('position', new T.BufferAttribute(l.position, 3));
  g.setAttribute('color', new T.BufferAttribute(l.color, 3, true));
  if (l.borde) g.setAttribute('borde', new T.BufferAttribute(l.borde, 1));
  if (l.normal) g.setAttribute('normal', new T.BufferAttribute(l.normal, 3, true));
  else {
    // Igual que las fachadas: acumular en flotante y cuantizar una sola vez.
    g.computeVertexNormals();
    const n = g.attributes.normal.array, compacta = new Int8Array(n.length);
    for (let i = 0; i < n.length; i++) compacta[i] = Math.round(n[i] * 127);
    g.setAttribute('normal', new T.BufferAttribute(compacta, 3, true));
  }
  if (l.ventana) g.setAttribute('ventana', new T.BufferAttribute(l.ventana, 1, true));
  if (l.panete) g.setAttribute('uv', new T.BufferAttribute(l.panete, 2));
  if (l.uv) {
    g.setAttribute('uv', new T.Float16BufferAttribute(l.uv, 2));
    g.setAttribute('surface', new T.BufferAttribute(l.surface, 1));
  }
  g.computeBoundingSphere();
  for (const a of [...Object.values(g.attributes), g.index])
    a.onUpload(function () {
      this.array = null;
    });
  return g;
}
const distancia = (p, x, z, w, h) =>
  Math.hypot(Math.max(0, x - p.x, p.x - x - w), Math.max(0, z - p.z, p.z - z - h));
const nuevoWorker = () =>
  new Worker(document.querySelector('meta[name=continente]').content, { type: 'module' });
import { cargar as cargarFichas } from '../bogota/ficha.js';
export function carga(ctx, indice, traer, crear = nuevoWorker) {
  const consulta = new URLSearchParams(globalThis.location?.search);
  const piloto = consulta.has('test') ? consulta.get('fachadas') : null;
  const publicadas = new Set(['-741_45', '-732_71', '-736_56', '-756_104', '-756_62']);
  const { world, scene, gfx } = ctx,
    { tiles, blocks } = world;
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  firme(material);
  iluminar(material,ctx.clock);
  const noche = { value: 0 }, casas = { value: 0 };
  const vivero = arbolado(noche);
  const fachada = facade(noche,casas);
  let panete;
  function acabado() {
    if (panete) return panete;
    panete = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .94 });
    panete.name = 'Pañete de la Carrera 3';
    panete.onBeforeCompile = s => {
      Object.assign(s.uniforms, { noche, casas });
      s.vertexShader = 'attribute float ventana; varying float vano;\n' + s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n vano = ventana;');
      s.fragmentShader = 'uniform float noche, casas; varying float vano;\n' + s.fragmentShader.replace(
        '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vano > 0. && vano < casas && vano < 1.) totalEmissiveRadiance += noche*vec3(.85,.49,.21);`);
      // El gris de detalle es un multiplicador lineal (media 219/255), no otra pintura.
      // Conservar el relieve y parte del contraste solar. De noche manda la luz real.
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        if (vano > .999) {
          vec3 pintura = diffuseColor.rgb;
          #ifdef USE_MAP
            pintura *= 255. / 219.;
          #endif
          outgoingLight = mix(outgoingLight, pintura, .79 * (1. - noche));
        }
        #include <opaque_fragment>`);
    };
    if (gfx.level === 'alto' || gfx.level === 'escritorio') {
      const loader = new T.TextureLoader();
      for (const [nombre, archivo] of [['normalMap','normal'], ['roughnessMap','rough'], ['map','gris']]) {
        const mapa = loader.load(`./data/bogota/${archivo}.webp`);
        mapa.wrapS = mapa.wrapT = T.RepeatWrapping;
        panete[nombre] = mapa;
      }
      panete.normalScale.set(.45, .45);
    }
    return panete;
  }
  let descargas = 0;
  const cola = [];
  function quitar(b) {
    for (const m of b.meshes) {
      scene.remove(m);
      if (m.isInstancedMesh) vivero.quitar(m);
      else m.geometry.dispose();
    }
    b.meshArboles = null;
    b.meshes = [];
    b.bytes = 0;
  }
  function salir(t) {
    tiles.delete(t.id);
    t.control.abort();
    t.worker?.terminate();
    for (const b of blocks.values())
      if (b.t === t) {
        quitar(b);
        blocks.delete(b.key);
      }
  }
  function fallo(t, error) {
    if (tiles.get(t.id) !== t) return;
    t.error = error;
    // Si ya se conduce aquí, conservar el suelo publicado aunque falle otro bloque.
    t.reintento =
      t.listo || /SHA-256|Cabecera|Longitud|Tesela distinta/.test(error)
        ? Infinity
        : performance.now() + 8000;
    t.worker?.terminate();
  }
  async function abrir(f) {
    const t = { id: f.id, control: new AbortController(), x: (f.ix + 819) * ancho, z: (134 - f.iz) * alto };
    tiles.set(f.id, t);
    descargas++;
    try {
      const buffer = await traer(f, t.control.signal);
      const fichas = (piloto === null ? publicadas.has(f.id) : f.id === piloto)
        ? await cargarFichas(f, t.control.signal).catch(() => undefined) : undefined;
      const perfil = traer.perfil && (await traer.perfil(f, t.control.signal).catch(() => undefined));
      if (tiles.get(f.id) !== t) return;
      const worker = (t.worker = crear());
      worker.onerror = (e) => fallo(t, e.message);
      worker.onmessage = ({ data: d }) => {
        if (tiles.get(f.id) !== t) return;
        if (d.adicional) t.adicional = true;
        if (d.opcionalFallida) {
          t.adicional = false;
          t.ocupado = false;
          return;
        }
        if (d.error) return fallo(t, d.error);
        if (d.dem) t.relieve = relieve(d.dem);
        if (d.vias != null) t.vias = d.vias;
        if (d.listo) {
          t.listo = true;
          t.perfil = d.perfil;
          t.relieve.ciudad = d.ciudad;
          t.edificios = d.edificios;
        }
        if (d.lotes) {
          t.ocupado = false;
          cola.push([t, d]);
        }
      };
      worker.postMessage({ buffer, perfil, fichas, fuente: f.sha256 }, perfil ? [buffer, perfil] : [buffer]);
    } catch (e) {
      fallo(t, e.message);
    } finally {
      descargas--;
    }
  }
  const protegidos = () =>
    [ctx.player, ctx.estacionado?.()].filter(Boolean).map(({ x, z, vehicle, mode }) => {
      const perfil = profiles[mode === 'voet' ? 'voet' : vehicle];
      return { x, z, radio: perfil ? perfil.span + perfil.radius + 0.08 : 2.2 };
    });
  async function ampliar(t) {
    t.solicitada = true;
    descargas++;
    try {
      const d = await traer.extra(t, indice, t.control.signal);
      if (d && tiles.get(t.id) === t && t.id === idEn(ctx.player.x, ctx.player.z))
        t.worker.postMessage(d, [d.extra]);
      else t.sinExtra = true;
    } catch {
      t.sinExtra = true;
    } finally {
      descargas--;
    }
  }
  function publicar() {
    const inicio = performance.now();
    while (cola.length) {
      const [t, d] = cola.shift(),
        b = blocks.get(d.key);
      if (!b || b.t !== t) continue;
      if (b.datos && d.nivel < 2 && distancia(ctx.player, b.x, b.z, W, H) < 380) {
        b.pedido = false;
        continue;
      }
      if (d.ampliar) {
        if (!b.datos || b.nivel !== 2) continue;
        if (!permitido(d.cajas, ...protegidos())) {
          b.intentado = false;
          continue;
        }
        b.datos.buildings.push(...d.edificios);
        b.ampliado = true;
      } else {
        quitar(b);
        b.nivel = d.nivel;
        b.pedido = false;
        b.datos = d.datos;
        for(const r of b.datos?.roads??[]){
          const clave=([x,z])=>`${r.id}:${Math.round(x*10)}:${Math.round(z*10)}`;
          r.inicio??=clave(r.line[0]);r.fin??=clave(r.line.at(-1));
        }
        b.ampliado = b.intentado = false;
      }
      if (d.arboles?.length) {
        const m = vivero.bloque(d.arboles, b.x, b.z);
        b.bytes += [...Object.values(m.geometry.attributes), m.geometry.index, m.instanceMatrix, m.instanceColor]
          .reduce((n, a) => n + a.array.byteLength, 0);
        b.meshArboles = m;
        b.meshes.push(m);
        scene.add(m);
      }

      for (const l of d.lotes) {
        if (!l?.index.length) continue;
        const g = geometria(l),
          mesh = new T.Mesh(g, l.panete ? acabado() : l.uv ? fachada : material);
        b.bytes += [...Object.values(g.attributes), g.index].reduce((n, a) => n + a.array.byteLength, 0);
        b.meshes.push(mesh);
        scene.add(mesh);
      }
      if (performance.now() - inicio >= 3) break;
    }
  }
  let solicitud, escenaParque;
  function dibujar(alcance) {
    if (!world.parque) return;
    if (alcance < 2100) escenaParque ??= vistaParque(world.parque, ctx);
    else if (alcance > 2400) {
      escenaParque?.dispose();
      escenaParque = undefined;
    }
    escenaParque?.actualizar();
  }
  function retirar() {
    solicitud?.abort();
    solicitud = undefined;
    escenaParque?.dispose();
    escenaParque = world.parque = undefined;
    for (const t of tiles.values())
      if (t.parque) {
        t.worker.postMessage({ retirarParque: true });
        t.parque = false;
      }
  }
  function actualizar(dt = 0) {
    noche.value = oscuridad(ctx.clock?.hours ?? 12);
    casas.value = ocupacion(ctx.clock?.hours ?? 12);
    ctx.dt = dt;
    vivero.tiempo.value += dt;
    const p = ctx.player;
    Object.assign(ctx.origen, origen(p));
    const vista = 1250 * gfx.view,
      radio = Math.max(1500, vista + 250);
    const futuro = { x: p.x - 15 * p.speed * Math.sin(p.yaw), z: p.z - 15 * p.speed * Math.cos(p.yaw) };
    const cerca = (x, z, w, h) => Math.min(distancia(p, x, z, w, h), distancia(futuro, x, z, w, h));
    for (const t of tiles.values()) if (cerca(t.x, t.z, ancho, alto) > radio + 550) salir(t);
    const ix = Math.floor(p.x / ancho) - 819,
      iz = 134 - Math.floor(p.z / alto);
    for (const i of [0, -1, 1])
      for (const j of [0, -1, 1]) {
        const f = indice.mapa.get(`${ix + i}_${iz + j}`);
        if (!f || descargas >= 2 || cerca((ix + i + 819) * ancho, (134 - iz - j) * alto, ancho, alto) > radio)
          continue;
        const anterior = tiles.get(f.id);
        if (anterior?.error && performance.now() > anterior.reintento) salir(anterior);
        if (!tiles.has(f.id)) abrir(f);
      }
    publicar();
    const alcance = cerca(centro.x, centro.z, 0, 0);
    if (solicitud && alcance > vista + 2550) retirar();
    if (!solicitud && alcance < vista + 2100) {
      const control = (solicitud = new AbortController());
      fetch('./data/parques/23592328.json', {
        signal: AbortSignal.any([control.signal, AbortSignal.timeout(6000)]),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!control.signal.aborted) world.parque = parque(d);
        })
        .catch(() => {
          if (!control.signal.aborted) world.parque = null;
        });
    }
    dibujar(alcance);
    let memoria = 0;
    for (const b of blocks.values()) memoria += b.bytes;
    for (const t of tiles.values()) {
      if (!t.listo) continue;
      let siguiente,
        menor = Infinity;
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const x = t.x + i * W,
            z = t.z + j * H,
            key = clave(x + 1, z + 1),
            d = cerca(x, z, W, H);
          let b = blocks.get(key);
          if (d > vista + 350) {
            if (b) {
              quitar(b);
              blocks.delete(key);
            }
            continue;
          }
          if (!b) {
            if (d > vista) continue;
            b = { x, z, i, j, key, t, meshes: [], nivel: -1, bytes: 0 };
            blocks.set(key, b);
          }
          for (const m of b.meshes) {
            if (m.isInstancedMesh) vivero.detalle(m, d, gfx.level === 'basico');
            m.position.set(x - ctx.origen.x, 0, z - ctx.origen.z);
            m.visible = distancia(p, x, z, W, H) < vista;
          }
          const detalle = 280,
            medio = 700 * gfx.view;
          const nivel =
            d < detalle + (b.nivel === 2 ? 100 : 0)
              ? 2
              : d < medio + (b.nivel === 1 ? 120 : 0) && memoria < (b.nivel === 1 ? 48e6 : 40e6)
                ? 1
                : 0;
          const prioridad = d + distancia(p, x, z, W, H) * 0.25;
          if (!b.pedido && b.nivel !== nivel && prioridad < menor) {
            siguiente = { key, i, j, nivel };
            menor = prioridad;
          }
        }
      if (siguiente && !t.ocupado && !t.error) {
        const b = blocks.get(siguiente.key);
        if (distancia(centro, b.x, b.z, W, H) < 1050 && solicitud && !t.parque) {
          if (world.parque === undefined) continue;
          if (world.parque) {
            siguiente.parque = world.parque.d;
            t.parque = true;
          }
        }
        t.ocupado = true;
        blocks.get(siguiente.key).pedido = true;
        t.worker.postMessage(siguiente);
      }
    }
    const actual = tiles.get(idEn(p.x, p.z));
    if (traer.extra && actual?.listo && !actual.error && world.listo(p.x, p.z) && memoria < 32e6) {
      if (!actual.solicitada && descargas < 2) ampliar(actual);
      if (actual.adicional && !actual.ocupado)
        for (const b of blocks.values()) {
          if (
            b.t !== actual ||
            b.nivel !== 2 ||
            b.pedido ||
            b.intentado ||
            distancia(p, b.x, b.z, W, H) > 240
          )
            continue;
          b.intentado = actual.ocupado = true;
          actual.worker.postMessage({ ampliar: true, key: b.key, i: b.i, j: b.j, protegidos: protegidos() });
          break;
        }
    }
    world.bytes = memoria + (escenaParque?.bytes ?? 0);
    world.actualizar(p);
  }
  async function inicio(signal) {
    const p = ctx.player;
    const id = idEn(p.x, p.z);
    if (!indice.mapa.has(id)) throw Error('Sin cobertura');
    while (true) {
      signal?.throwIfAborted();
      actualizar();
      const t = tiles.get(id);
      if (t?.error) throw Error(t.error);
      if (
        world.listo(p.x, p.z) &&
        ![...blocks.values()].some((b) => !b.datos && distancia(p, b.x, b.z, W, H) < 90)
      )
        return;
      await new Promise(requestAnimationFrame);
    }
  }
  async function completar(pos, signal) {
    if (!traer.extra) return;
    const limite = performance.now() + 1600;
    Object.assign(ctx.player, pos);
    while (performance.now() < limite) {
      signal?.throwIfAborted();
      actualizar();
      const t = tiles.get(idEn(pos.x, pos.z));
      if (!t || t.sinExtra || t.adicional === false || t.error || world.bytes >= 32e6) break;
      if (
        blocks.get(clave(pos.x, pos.z))?.ampliado &&
        ![...blocks.values()].some((b) => b.t === t && !b.ampliado && distancia(pos, b.x, b.z, W, H) < 60)
      )
        break;
      await new Promise(requestAnimationFrame);
    }
  }
  function dispose() {
    retirar();
    for (const t of tiles.values()) salir(t);
    cola.length = 0;
    material.dispose();
    fachada.dispose();
    if (panete) {
      for (const mapa of [panete.map, panete.normalMap, panete.roughnessMap]) mapa?.dispose();
      panete.dispose();
    }
    vivero.dispose();
  }
  return { actualizar, inicio, completar, salir, dispose };
}