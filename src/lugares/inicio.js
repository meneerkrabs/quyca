import { mando as leerMando } from '../inicio/panel.js';
import { personal } from './ambiente.js';
import { mover, barreras } from './paseo.js';
import { efectuar } from './compra.js';
import { idEn } from '../continente/mundo.js';
import { dispose } from '../interiors/scene.js';
import { ocupadoAlCargar } from './obstaculos.js';
import { fuente } from './carga.js';
import { FIRMA_LUGARES } from './publicado.js';
import { rotulo, fachadas, visibles, despejar, isla } from './fachadas.js';
import { sala, acciones } from './sala.js';

export function visitas(
  ctx,
  url,
  estado,
  firma = FIRMA_LUGARES,
) {
  const capa = fuente(url, firma),
    { player: p, world, camera, scene, t } = ctx;
  const panel = document.createElement('div');
  panel.className = 'co-bar';
  panel.style.cssText =
    'top:auto;bottom:max(22%,185px);left:50%;transform:translateX(-50%);width:max-content;text-align:center;z-index:11';
  panel.hidden = true;
  const estilo = document.createElement('style');
  estilo.textContent = '.co-bar button:focus{outline:3px solid #ffdc62;outline-offset:1px}';
  document.head.append(estilo);
  ctx.hud.append(panel);
  const mando = ctx.hud.querySelector('.drive-pad');
  const clavePartida = ctx.test ? 'quyca.test.game' : 'quyca.game';
  const figuras = personal(ctx),
    teclas = new Set(),
    pose = { x: 0, z: 0, yaw: 0 };
  const ambiente = scene.children.find((m) => m.isHemisphereLight);
  const exterior = ambiente?.color.clone();
  let paredes = [],
    ultimo = 0;
  let dibujados = [];
  let cerca,
    edificio,
    malla,
    clave = '',
    proxima = 0,
    anterior;
  function boton(texto, fn) {
    const b = document.createElement('button');
    b.textContent = texto;
    b.onclick = fn;
    panel.append(b);
    return b;
  }
  function enfocar(paso) {
    const botones = [...panel.querySelectorAll('button:enabled:not([hidden]):not([tabindex="-1"])')];
    const i = botones.indexOf(document.activeElement);
    botones[i < 0 ? 0 : (i + paso + botones.length) % botones.length]?.focus();
  }
  leerMando((pulso) => {
    if (document.querySelector('dialog.inicio[open]')) return;
    if (!edificio) {
      if (cerca && pulso(0)) entrar(cerca);
      return;
    }
    if (pulso(1)) salir();
    else if (pulso(12) || pulso(14)) enfocar(-1);
    else if (pulso(13) || pulso(15)) enfocar(1);
    else if (pulso(0)) {
      enfocar(0);
      document.activeElement.click();
    }
  });
  function salir() {
    if (!edificio) return;
    if (mando) mando.style.visibility = '';
    figuras(null);
    teclas.clear();
    paredes = [];
    dispose(edificio);
    edificio = null;
    if (ambiente) ambiente.color.copy(exterior);
    camera.far = anterior.far;
    camera.fov = anterior.fov;
    camera.updateProjectionMatrix();
    panel.style.bottom = 'max(22%,185px)';
    camera.position.copy(anterior.position);
    camera.quaternion.copy(anterior.quaternion);
    ctx.paused = false;
    p.busy = null;
    panel.hidden = true;
    proxima = 0;
    cerca = null;
  }
  function mirar() {
    const altura = edificio.position.y + 1.65;
    camera.position.set(ctx.origen.x + pose.x, altura, ctx.origen.z + pose.z);
    camera.rotation.set(-0.09, pose.yaw, 0, 'YXZ');
  }
  function entrar(l) {
    l = dibujados.find((v) => v.id === l?.id);
    if (
      !l?.frente ||
      ![...world.blocks.values()].some(
        (b) =>
          b.nivel === 2 &&
          b.datos?.buildings.some((c) => c.ring === l.ring) &&
          b.meshes.some((m) => m.visible),
      )
    )
      return false;
    const a = acciones(l);
    if (
      !a ||
      edificio ||
      ctx.paused ||
      p.mode !== 'voet' ||
      Math.hypot(p.x - l.puerta[0], p.z - l.puerta[1]) > 3.2
    )
      return false;
    if (mando) mando.style.visibility = 'hidden';
    edificio = sala(l);
    anterior = camera.clone();
    edificio.position.y = 6400;
    scene.add(edificio);
    ctx.paused = true;
    p.busy = 'lugares';
    if (ambiente) ambiente.color.set(edificio.userData.luz ?? '#fffbeb');
    camera.far = 130;
    camera.fov = camera.aspect < 1 ? 91 : 68;
    camera.updateProjectionMatrix();
    panel.style.bottom = '4%';
    panel.style.maxHeight='88dvh';
    panel.style.overflowY='auto';
    Object.assign(pose, {
      x: 0,
      z: l.formato === 'estadio' ? -5 : -.62,
      yaw: ['hotel', 'hostal', 'hospital'].includes(l.formato)
        ? 0.4
        : ['gasolinera', 'tienda', 'farmacia'].includes(l.formato)
          ? 0.14
          : ['ropa', 'muebles', 'peluquería'].includes(l.formato)
            ? 0.45
            : l.formato === 'estadio'
              ? 0.51
              : 0,
    });
    figuras(edificio.userData.personal);
    paredes = barreras(edificio);
    for (const [x, z] of edificio.userData.personal.puestos)
      paredes.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2]);
    if (l.formato === 'estadio') paredes.push([-35, 0, 35, 1], [-35, -95, 35, -94]);
    ultimo = performance.now();
    mirar();
    panel.replaceChildren();
    panel.hidden = false;
    const texto = document.createElement('div');
    panel.append(texto);
    texto.textContent = t('Verzonnen inrichting', 'Distribución ficticia') + ' · ' + rotulo(l);
    for (const [etiqueta, codigo] of [
      ['↶', 'ArrowLeft'],
      ['←', 'KeyA'],
      ['↑', 'KeyW'],
      ['↓', 'KeyS'],
      ['→', 'KeyD'],
      ['↷', 'ArrowRight'],
    ]) {
      const b = document.createElement('button');
      b.textContent = etiqueta;
      b.tabIndex = -1;
      b.onmousedown = (e) => e.preventDefault();
      b.style.touchAction = 'none';
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId);
        teclas.add(codigo);
      };
      b.onlostpointercapture = () => teclas.delete(codigo);
      panel.append(b);
    }
    let cobro = -Infinity;
    const accion = boton(t(a[0], a[1]) + (a[2] ? ` $${a[2]}` : ''), (e) => {
      if (!edificio || e.detail > 1 || performance.now() - cobro < 450) return;
      if (!a[2]) {
        pose.yaw += Math.PI / 3;
        mirar();
        return;
      }
      const ok = efectuar(estado, ctx.clock, clavePartida, localStorage, a[1], ctx.partida);
      if (ok) cobro = performance.now();
      texto.textContent =
        rotulo(l) +
        ' · ' +
        (ok
          ? `$${estado.cash} · ${t('Energie', 'Energía')} ${Math.round(estado.energy)}%`
          : t('Betaling of opslag mislukt', 'No se pudo pagar o guardar'));
    });
    if (l.formato==='gasolinera') {
      boton(t('Koffie','Tinto')+' $1500',()=>{
        if (performance.now()-cobro<450) return;
        const ok=efectuar(estado,ctx.clock,clavePartida,localStorage,'Tinto',ctx.partida);
        if (ok) cobro=performance.now();
        texto.textContent=ok ? `Tinto · $${estado.cash}` : t('Betaling mislukt','No se pudo pagar');
      });
      boton(t('Banden oppompen','Inflar llantas'),()=>{texto.textContent=t('Banden op spanning','Llantas calibradas');});
      boton(t('Toilet','Baño'),()=>{texto.textContent=t('Toilet bezocht','Usaste el baño');});
    }
    ctx.salud?.visitar(l,boton,texto);
    boton(t('Naar buiten', 'Salir'), salir);
    boton(t('Menu', 'Menú'), () => ctx.lugares.menu());
    accion.focus();
    return true;
  }
  addEventListener(
    'keydown',
    (e) => {
      if (edificio) {
        e.stopImmediatePropagation();
        if (e.key === 'Enter' || e.key === ' ') {
          if (e.repeat) e.preventDefault();
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          enfocar(e.shiftKey ? -1 : 1);
        } else if (e.key === 'Escape') salir();
        else if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(e.code)) {
          e.preventDefault();
          teclas.add(e.code);
        }
      } else if (cerca && !e.repeat && e.code === 'KeyF' && !ctx.paused) entrar(cerca);
    },
    true,
  );
  addEventListener('keyup', (e) => teclas.delete(e.code));
  addEventListener('blur', () => teclas.clear());
  function actualizar() {
    if (edificio) {
      const ahora = performance.now(),
        dt = Math.min(0.08, (ahora - ultimo) / 1000);
      ultimo = ahora;
      const pulsada = (k) => Number(teclas.has(k));
      pose.yaw += (pulsada('ArrowLeft') - pulsada('ArrowRight')) * dt * 1.8;
      mover(
        pose,
        pulsada('KeyD') - pulsada('KeyA'),
        (pulsada('KeyW') || pulsada('ArrowUp')) - (pulsada('KeyS') || pulsada('ArrowDown')),
        dt,
        paredes,
      );
      mirar();
      return;
    }
    if (ctx.paused) {
      panel.hidden = true;
      cerca = null;
      proxima = 0;
      return;
    }
    const ahora = performance.now();
    if (ahora < proxima) return;
    proxima = ahora + 220;
    const ids = new Set();
    for (const x of [-200, 200]) for (const z of [-200, 200]) ids.add(idEn(p.x + x, p.z + z));
    capa.ver(
      [...ids].filter((id) => world.tiles.has(id)),
      ahora,
      p.x,
      p.z,
    );
    const dentro = [];
    const casas = new Map();
    for (const b of world.blocks.values())
      if (b.nivel === 2 && b.datos && b.meshes.some((m) => m.visible))
        for (const casa of b.datos.buildings) casas.set(b.t.id + ':' + casa.id, casa.ring);
    for (const item of capa.datos.values())
      for (const l of item.lista ?? []) {
        const [x, z] = l.puerta ?? [l.x, l.z];
        if (l.centro || Math.abs(x - p.x) > 150 || Math.abs(z - p.z) > 150 || !world.listo(x, z)) continue;
        if (world.parque?.dentro(l.x, l.z) || world.parque?.dentro(x, z)) continue;
        dentro.push(l);
      }
    const candidatos = visibles(dentro, casas, p);
    for (const l of candidatos)
      if (l.formato === 'gasolinera') {
        l.surtidorExterior = !!ctx.tanqueo;
        l.isla = !l.surtidorExterior && !!l.frente && isla(l.frente, world.space, world.space.ground(l.frente.x, l.frente.z));
      }
    const gente = ctx.vida?.peatones?.() ?? [];
    const lista = candidatos.filter((l) =>
      dibujados.some((o) => o.id === l.id && o.isla === l.isla && o.frente?.x === l.frente?.x && o.frente?.z === l.frente?.z) ||
      !ocupadoAlCargar(l, gente));
    dibujados = lista;
    const nueva = [
      ctx.origen.x,
      ctx.origen.z,
      ...lista
        .map((l) => l.id + (l.isla ? '+' : '') + (l.frente ? ':' + l.frente.x + ':' + l.frente.z : ''))
        .sort(),
    ].join(':');
    despejar(world.blocks.values(), lista);
    if (nueva !== clave) {
      if (malla) dispose(malla);
      malla = null;
      clave = nueva;
      if (lista.length) {
        malla = fachadas(ctx, lista);
        scene.add(malla);
      }
    }
    const l = p.mode === 'voet' && lista.find((v) => v.d < 3.1 && v.frente && acciones(v));
    if (cerca?.id !== l?.id) {
      cerca = l;
      panel.hidden = !l;
      if (l) {
        panel.replaceChildren();
        boton(rotulo(l) + ' · ' + t('Binnen · F', 'Entrar · F'), () => entrar(l));
      }
    }
  }
  return {
    actualizar,
    consultar: capa.consultar,
    calle: () => dibujados,
    get muebles() {
      return malla?.userData.muebles;
    },
    get dentro() {
      return !!edificio;
    },
    ...(ctx.test ? { entrar, salir, capa, estado, pose, visibles: () => dibujados } : {}),
  };
}