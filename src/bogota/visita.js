import { PerspectiveCamera } from 'three';
import { people } from '../models/people.js';
import { escenario } from './escena.js';
import { excursion } from './cerro.js';
import { taller } from './muro.js';
import { ciclovia } from '../ciclovia/visita.js';
import { enRed } from './acceso.js';
import { altura, inicio, paso, saludo, suelo, vecinos, venta } from './plaza.js';

// Una sola escena por partida, incluso si se vuelve a entrar desde el menú.
export async function preparar(ctx) {
  const {hud,player,renderer,t} = ctx;
  const scene = escenario(), camera = new PerspectiveCamera(70,1,.05,120);
  const gente = await people({scene,camera,quality:ctx.quality,gfx:ctx.gfx},8);
  const panel = document.createElement('section');
  panel.className = 'plaza-hud';
  panel.innerHTML = `<style>
    #hud:has(.plaza-hud)>:not(.drive-pad,.plaza-hud), #hud:has(.plaza-hud) .drive-extra{display:none!important}
    .plaza-hud{position:absolute;inset:calc(14px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) auto calc(12px + env(safe-area-inset-left));display:flex;align-items:start;justify-content:space-between;gap:8px}
    .plaza-hud>*{background:#16333aeb;color:white;border:0;border-radius:14px;padding:10px 12px;font:600 14px/1.45 system-ui}
    .plaza-hud header{border-left:4px solid #ffc852}
    .plaza-hud button{cursor:pointer;background:#185949;min-height:44px}
    .plaza-voz{position:fixed;bottom:calc(135px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(94vw - env(safe-area-inset-left) - env(safe-area-inset-right));text-align:center}
    .plaza-voz:empty{display:none}
    .plaza-cerro{position:absolute;top:calc(100% + 8px);left:0}
    .plaza-muro{position:absolute;top:calc(100% + 8px);right:0}
    .plaza-bici{position:absolute;top:calc(100% + 62px);left:0}
    @media(max-width:370px){.plaza-muro{top:calc(100% + 60px);left:0;right:auto}.plaza-bici{top:calc(100% + 114px)}}
  </style><header>Plaza de Bolívar<br><small></small></header><button class="plaza-volver"></button><output class="plaza-voz"></output><button class="plaza-cerro"></button><button class="plaza-muro"></button><button class="plaza-bici">Ciclovía</button>`;
  const volver = panel.querySelector('button'), cota = panel.querySelector('small'), voz = panel.querySelector('output');
  const traslado = panel.querySelector('.plaza-cerro');
  const pintar = panel.querySelector('.plaza-muro');
  const bici = panel.querySelector('.plaza-bici');
  pintar.textContent=t('Oefenmuur','Pintar muro');
  function persona(look,x,z,yaw,clip='idle') {
    gente.add({id:look,look,x,y:suelo(x,z),z,yaw,clip,speed:1.35});
  }
  return function entrar(alVolver) {
    const dibujar = ctx.draw, anterior = player.busy, p = inicio();
    let tiempo = 0, cerro, muro, ciclo;
    function regresar() {
      const origen=ciclo ? bici : muro ? pintar : traslado;
      (ciclo || muro || cerro).quitar();
      ciclo = muro = cerro = null;
      ctx.drive.resetInput();
      origen.focus({preventScroll:true});
    }
    const libre=()=>!ciclo && !muro && !cerro && ctx.plaza?.p===p && !enRed(ctx);
    bici.onclick=()=>{
      if (libre()) ciclo=ciclovia(ctx,panel,regresar);
    };
    pintar.onclick=()=>{
      if (libre()) muro=taller(ctx,panel,regresar);
    };
    traslado.textContent = t('Naar de voet van Monserrate','Ir al pie de Monserrate')+' · F';
    traslado.onclick = () => {
      if (libre()) cerro = excursion(ctx,panel,regresar);
    };
    function salir() {
      if (ctx.plaza?.p !== p) return;
      cerro?.quitar();
      ciclo?.quitar();
      muro?.quitar();
      panel.remove();
      ctx.draw = dibujar;
      player.busy = anterior;
      ctx.plaza = null;
      ctx.drive.resetInput();
      alVolver?.();
    }
    function update(dt) {
      if (enRed(ctx)) return salir();
      if (ctx.input.enter) return ciclo || cerro || muro ? regresar() : salir();
      if (ciclo) return ciclo.actualizar(dt);
      if (muro) return;
      if (cerro) return cerro.actualizar(dt);
      if (ctx.input.action) return traslado.click();
      paso(p,ctx.input,dt);
      tiempo += dt;
      if (camera.aspect !== ctx.camera.aspect) {
        camera.aspect = ctx.camera.aspect;
        camera.fov = camera.aspect < 1 ? 98 : 70;
        camera.updateProjectionMatrix();
      }
      camera.position.set(p.x,suelo(p.x,p.z)+1.62,p.z);
      camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
      const cerca = saludo(p);
      persona(8,venta[0],venta[1]-.84,0,cerca==='venta'?'wave':'idle');
      const [x,z] = vecinos;
      persona(6,x-.58,z,cerca==='vecinos'?Math.atan2(p.x-x,p.z-z):Math.PI/2,cerca==='vecinos'?'wave':'idle');
      persona(9,x+.58,z,-Math.PI/2);
      for (let i=0;i<5;i++) {
        const a = i*1.25+tiempo*.15;
        const u = 9*Math.sin(a), v = 9*Math.cos(a);
        if (Math.hypot(u-p.x,v-p.z)>.7) persona(11+i,u,v,a+Math.PI/2,'walk');
      }
      gente.flush(dt);
      const texto = cerca==='venta' ? t('Warme empanada’s! Wil je er ají bij?', '¡Empanadas calienticas! ¿Le echo ají?') :
        cerca==='vecinos' ? t('Goedemorgen! Hoe gaat het?', '¡Buenos días! ¿Cómo le va?') : '';
      if (voz.textContent!==texto) voz.textContent = texto;
      const metros = t('Maquette · ca. ','Maqueta · aprox. ')+Math.round(altura(p.x,p.z))+'\u00a0m';
      if (cota.textContent!==metros) cota.textContent = metros;
    }
    volver.textContent = t('Terug','Volver')+' · San Andrés';
    volver.onclick = salir;
    hud.append(panel);
    player.busy = 'plaza';
    ctx.plaza = {p,camera,update,salir:()=>ciclo || cerro || muro ? regresar() : salir()};
    ctx.draw = () => {
      if (ciclo) return ciclo.dibujar();
      if (cerro) {
        renderer.info.reset();
        return cerro.dibujar();
      }
      if (!renderer.info.autoReset) renderer.info.reset();
      renderer.render(scene,camera);
    };
    try {
      ctx.drive.resetInput();
      volver.focus({preventScroll:true});
      update(0);
    } catch (error) {
      salir();
      throw error;
    }
  };
}
