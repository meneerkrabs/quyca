import { idEn } from '../continente/mundo.js';
import { dispose } from '../interiors/scene.js';
import { fuente } from './carga.js';
import { rotulo, fachadas, visibles } from './fachadas.js';
import { sala, acciones } from './sala.js';

export function visitas(
  ctx,
  url,
  estado,
  firma = '33f9d3f4c99f108f2c03d792215e77ce2df6e1c860d3ed079ceddf9682658cf6',
) {
  const capa = fuente(url, firma),
    { player: p, world, camera, scene, t } = ctx;
  const panel = document.createElement('div');
  panel.className = 'co-bar';
  panel.style.cssText =
    'top:auto;bottom:max(22%,185px);left:50%;transform:translateX(-50%);width:max-content;text-align:center;z-index:11';
  panel.hidden = true;
  ctx.hud.append(panel);
  const mando = ctx.hud.querySelector('.drive-pad');
  const sesion = { agua: 0, comidas: 0, litros: 0, horas: 0 };
  let dibujados=[];
  let cerca,
    edificio,
    malla,
    clave = '',
    proxima = 0,
    angulo = 0,
    paso = 0,
    anterior;
  function boton(texto, fn) {
    const b = document.createElement('button');
    b.textContent = texto;
    b.onclick = fn;
    panel.append(b);
  }
  function salir() {
    if (!edificio) return;
    if (mando) mando.style.visibility = '';
    dispose(edificio);
    edificio = null;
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
    camera.position.set(ctx.origen.x, altura, ctx.origen.z - 0.55 - paso);
    camera.rotation.set(-0.14, angulo, 0, 'YXZ');
  }
  function entrar(l) {
    l=dibujados.find(v=>v.id===l?.id);
    if(!l?.frente || !world.buildings.some(b=>b.ring===l.ring))return false;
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
    camera.fov = camera.aspect < 1 ? 91 : 68;
    camera.updateProjectionMatrix();
    panel.style.bottom = '4%';
    paso = 0;
    angulo = l.formato === 'estadio' ? 0.49 : camera.aspect < 1 ? 0.36 : 0.12;
    mirar();
    panel.replaceChildren();
    panel.hidden = false;
    const texto = document.createElement('div');
    panel.append(texto);
    texto.textContent = t('Verzonnen inrichting', 'Distribución ficticia') + ' · ' + rotulo(l);
    boton('↶', () => {
      angulo += 0.42;
      mirar();
    });
    boton('↷', () => {
      angulo -= 0.42;
      mirar();
    });
    boton('↑', () => {
      paso = Math.min(paso + 0.7, l.formato === 'estadio' ? 80 : 3.4);
      mirar();
    });
    boton('↓', () => {
      paso = Math.max(0, paso - 0.7);
      mirar();
    });
    boton(t(a[0], a[1]) + (a[2] ? ` $${a[2]}` : ''), () => {
      if (estado.cash < a[2]) {
        texto.textContent = t('Niet genoeg geld', 'Saldo insuficiente');
        return;
      }
      estado.cash -= a[2];
      if (!a[2]) {
        angulo += Math.PI / 3;
        mirar();
        return;
      }
      if (a[1] === 'Comprar agua')
        texto.textContent = t('Flessen water', 'Botellas de agua') + ': ' + ++sesion.agua;
      if (a[1] === 'Comer') texto.textContent = t('Maaltijden', 'Comidas') + ': ' + ++sesion.comidas;
      if (a[1] === 'Tanquear')
        texto.textContent = t('Getankt', 'Combustible') + ': ' + (sesion.litros += 3) + ' L';
      if (a[1] === 'Dormir') {
        sesion.horas += 8;
        ctx.clock.day += Math.floor((ctx.clock.hours + 8) / 24);
        ctx.clock.hours = (ctx.clock.hours + 8) % 24;
        texto.textContent = t('Geslapen', 'Descanso') + ': ' + sesion.horas + ' h';
      }
    });
    boton(t('Naar buiten', 'Salir'), salir);
    return true;
  }
  addEventListener(
    'keydown',
    (e) => {
      if (edificio) {
        e.stopImmediatePropagation();
        if (e.code === 'Escape') salir();
      } else if (cerca && !e.repeat && e.code === 'KeyF' && !ctx.paused) entrar(cerca);
    },
    true,
  );
  function actualizar() {
    if (edificio) return;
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
    );
    const dentro = [];
    const casas = new Map();
    for(const b of world.blocks.values())if(b.nivel===2&&b.datos&&b.meshes.some(m=>m.visible))
      for(const casa of b.datos.buildings)casas.set(b.t.id+':'+casa.id,casa.ring);
    for (const item of capa.datos.values())
      for (const l of item.lista ?? []) {
        const [x, z] = l.puerta ?? [l.x, l.z];
        if (l.centro || Math.abs(x - p.x) > 150 || Math.abs(z - p.z) > 150 || !world.listo(x, z)) continue;
        dentro.push(l);
      }
    const lista=visibles(dentro,casas,p);
    dibujados=lista;
    const nueva = [ctx.origen.x, ctx.origen.z, ...lista.map((l) => l.id + (l.frente ? '+' : ''))].join(':');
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
    get dentro() {
      return !!edificio;
    },
    ...(ctx.test ? { entrar, salir, capa, sesion, visibles:()=>dibujados } : {}),
  };
}
