import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { capas } from '../src/continente/capas.js';

// Destino, hora, posición y objetivo relativos al punto de referencia, avance.
const tomas={
  isla:['',10,[-80,22,-42],[50,1,2],[28,-4,3]],
  lago:['simon-bolivar',7,[-65,24,75],[60,2,-50],[28,-4,0]],
  via:['4.609,-75.604',16,[38,18,-27],[-15,1,0],[-12,0,-5]],
  centro:['10.426,-75.551',13,[-132,46,-150],[0,2,0],[28,-4,-6]],
  luna:['',18.8,[90,12,-35],[-45,3,-14],[-24,1,0]],
};
const [direccion,salida='tomas',...lista]=process.argv.slice(2);
const prueba=!!process.env.FOTOS, fps=24, pasos=prueba?1:fps*6;
const b=await chromium.launch({channel:'chrome',args:['--use-mock-keychain','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:prueba?{width:800,height:450}:{width:1280,height:720}});
const temporal=mkdtempSync(join(tmpdir(),'tomas-'));
mkdirSync(salida,{recursive:true});
function codificar(...args){
  const res=spawnSync(process.env.FFMPEG||'/opt/homebrew/bin/ffmpeg',['-loglevel','error','-y',...args]);
  if(res.status!==0) throw res.error||Error(res.stderr.toString());
}
try {
  for(const nombre of lista.length?lista:Object.keys(tomas)){
    const [lugar,hora,desde,hacia,avance]=tomas[nombre];
    const url=new URL(direccion);
    url.search=new URLSearchParams({test:1,manual:1,nivel:'escritorio',hora,dia:3,...(lugar?{
      lugar,mapa:capas[0].url,edificios:capas[1].url,vias:'https://meneerkrabs.github.io/quyca-vias/vias/v1/'
    }:{})});
    await p.goto(url.href);
    await p.waitForFunction(()=>window.quyca?.frames>5||document.querySelector('#laden button'),null,{timeout:60000});
    if(!await p.evaluate(()=>!!window.quyca)) {
      console.error(nombre,await p.locator('#laden').innerText());
      if(prueba) continue;
      throw Error(nombre);
    }
    await p.waitForTimeout(prueba?2000:5000);
    console.log(nombre,await p.evaluate(({hora,lugar})=>{
      const {ctx,step}=quyca;
      ctx.renderer.setAnimationLoop(null);
      ctx.clock.rate=0;
      ctx.clock.hours=hora;
      Object.assign(ctx.weather,{rain:0,wet:0,cloud:.3,wind:5,windDir:70,live:false});
      const {x,z}=lugar?ctx.player:ctx.pitchSpot;
      window.base=[x,ctx.drive.space.ground(x,z),z];
      if(!lugar)ctx.bus.emit('teleport',{x,z,yaw:0});
      ctx.lent=true;
      ctx.player.mode='voet';
      step(1/24);
      ctx.player.busy='foto';
      for(let i=0;i<20;i++)step(1/24);
      return [base,ctx.gfx.level,quyca.errors];
    },{hora,lugar}));
    await p.waitForTimeout(1200);
    for(let i=0;i<pasos;i++){
      const foto=await p.evaluate(({desde,hacia,avance,u,fps})=>{
        const {ctx,step}=quyca;
        const {camera,origen}=ctx;
        step(1/fps);
        const centro=[base[0]-(origen?.x||0),base[1],base[2]-(origen?.z||0)];
        camera.fov=46;
        camera.updateProjectionMatrix();
        camera.position.set(...desde.map((v,k)=>centro[k]+v+avance[k]*u));
        camera.lookAt(...hacia.map((v,k)=>centro[k]+v));
        ctx.draw();
        return ctx.renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1];
      },{desde,hacia,avance,u:i/pasos,fps});
      writeFileSync(prueba?join(salida,nombre+'.jpg'):join(temporal,i+'.jpg'),Buffer.from(foto,'base64'));
    }
    if(!prueba){
      codificar('-i',join(temporal,'0.jpg'),'-q:v','6',join(salida,nombre+'.jpg'));
      codificar('-framerate',String(fps),'-i',join(temporal,'%d.jpg'),'-an','-c:v','libx264','-crf','21','-maxrate','1550k','-bufsize','1550k','-pix_fmt','yuv420p','-movflags','+faststart',join(salida,nombre+'.mp4'));
    }
  }
} finally {await b.close();rmSync(temporal,{recursive:true,force:true});}
