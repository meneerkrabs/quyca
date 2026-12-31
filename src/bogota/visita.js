import { PerspectiveCamera } from 'three';
import { people } from '../models/people.js';
import { escenario } from './escena.js';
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
    .plaza-hud{position:absolute;inset:14px 12px auto;display:flex;align-items:start;justify-content:space-between;gap:8px}
    .plaza-hud>*{background:#16333aeb;color:white;border:0;border-radius:14px;padding:10px 12px;font:600 14px/1.45 system-ui}
    .plaza-hud header{border-left:4px solid #ffc852}
    .plaza-hud button{cursor:pointer;background:#185949;min-height:44px}
    .plaza-voz{position:fixed;bottom:145px;left:50%;transform:translateX(-50%);width:max-content;max-width:90vw;text-align:center}
    .plaza-voz:empty{display:none}
  </style><header>Plaza de Bolívar<br><small></small></header><button class="plaza-volver"></button><output class="plaza-voz"></output>`;
  const volver = panel.querySelector('button'), cota = panel.querySelector('small'), voz = panel.querySelector('output');
  function persona(look,x,z,yaw,clip='idle') {
    gente.add({id:look,look,x,y:suelo(x,z),z,yaw,clip,speed:1.35});
  }
  return function entrar() {
    const dibujar = ctx.draw, anterior = player.busy, p = inicio();
    let tiempo = 0;
    function salir() {
      if (ctx.plaza?.p !== p) return;
      panel.remove();
      ctx.draw = dibujar;
      player.busy = anterior;
      ctx.plaza = null;
    }
    function update(dt) {
      if (ctx.net.id !== 'ik' || ctx.peers.size || ctx.input.enter) return salir();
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
      const metros = 'Bogotá · ≈ '+altura(p.x,p.z).toFixed(1).replace('.',',')+' m';
      if (cota.textContent!==metros) cota.textContent = metros;
    }
    volver.textContent = t('Terug','Volver')+' · San Andrés';
    volver.onclick = salir;
    hud.append(panel);
    player.busy = 'plaza';
    ctx.plaza = {p,camera,update,salir};
    ctx.draw = () => {
      if (!renderer.info.autoReset) renderer.info.reset();
      renderer.render(scene,camera);
    };
    // La pulsación que abrió el menú no debe cerrar la visita.
    ctx.input.enter = false;
    update(0);
  };
}
