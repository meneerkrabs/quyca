// Tres Chrome, señalización y WebRTC reales. Ejecutar por separado, como hoteles-p2p.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { dorm } from '../src/interiors/stay.js';
import { score } from '../src/interiors/dormitory.js';

// Incluye el retardo asimétrico, dos ciclos del navegador y el arranque de audio.
const tolerance=450, delays=[90,35,360], runs=[];
const click=(page,id)=>page.locator(`[data-dorm="${id}"]`).click({timeout:8000});
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:16000});
try {
  let hash='';
  for(const name of ['Sol','Mar','Luna']) {
    const run=await open({query:'test&net=1&taal=es'+hash});
    runs.push(run);
    const {page}=run;
    await page.evaluate(({door:[x,z,yaw],delay,organizer})=>{
      const {ctx,modules}=quyca;
      ctx.setLang('es');
      // Omitir solo el renderizado costoso. Los dos módulos usan su reloj real.
      ctx.renderer.setAnimationLoop(null);
      ctx.clock.rate=0;
      const stamp=()=>performance.timeOrigin+performance.now();
      window.wire=[]; window.cues=[];
      const emit=ctx.bus.emit;
      ctx.bus.emit=(event,message)=>{
        if(event==='net:msg') {
          const {type,data}=message;
          if(type==='dorm' || (type==='interior' && data) || type==='barrier') {
            const entry={type,data,received:stamp()};
            window.wire.push(entry);
            // Solo retrasar la entrega local tras la recepción por el canal normal.
            if(type==='dorm') {
              setTimeout(()=>{entry.delivered=stamp();emit(event,message);},delay);
              return;
            }
          }
        }
        emit(event,message);
      };
      ctx.bus.on('interiors:audio',({id,kind,time,output})=>{
        const ac=output.context, tap=ac.createAnalyser();
        tap.fftSize=4096;
        output.connect(tap);
        const cue={id,kind,time,start:stamp()};
        window.cues.push(cue);
        // Medir la primera señal tras el filtro y la ganancia, no solo node.start().
        const samples=new Float32Array(tap.fftSize);
        const timer=setInterval(()=>{
          tap.getFloatTimeDomainData(samples);
          if(samples.some(v=>Math.abs(v)>.0001)) {
            cue.signal=stamp(); cue.audioTime=ac.currentTime;
          }
          if(cue.signal || stamp()-cue.start>1000) {
            clearInterval(timer); output.disconnect(tap);
          }
        },10);
        if(organizer && kind==='bags') setTimeout(()=>{
          window.departed=stamp();
          modules.net.session.leave();
        },80);
      });
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
      ctx.interiors.enter();
      window.service=setInterval(()=>{modules.net.update(); modules.interiors.update(.016);},16);
    },{door:dorm.puerta,delay:delays[runs.length-1],organizer:name==='Sol'});
    await page.locator('.game-net').click();
    await page.getByLabel('Nombre',{exact:true}).fill(name);
    await page.getByText('Conectar',{exact:true}).click();
    await page.waitForFunction(()=>quyca.ctx.net.id!=='ik');
    hash=new URL(page.url()).hash;
    await page.locator('.net-panel button:visible').first().click();
  }
  const [a,b,c]=runs.map(r=>r.page);
  await Promise.all(runs.map(({page})=>page.waitForFunction(()=>quyca.ctx.peers.size===2,null,{timeout:90000})));
  assert.ok(await a.evaluate(()=>quyca.ctx.net.host));
  async function book(page) {
    await page.evaluate(()=>{
      const {ctx,modules}=quyca;
      function walk(){
        ctx.input.throttle=1;
        for(let j=0;j<14;j++) modules.interiors.update(.05);
        ctx.input.throttle=0;
      }
      const press=()=>document.querySelector('.interiors-act').click();
      walk(); press(); press(); walk();
      // Una semilla de reparto fija, nunca las llaves o identificadores de sesión.
      const original=crypto.getRandomValues;
      try { crypto.getRandomValues=array=>array.fill(2); press(); }
      finally {crypto.getRandomValues=original;}
    });
    await page.locator('[data-dorm="start"]').waitFor();
  }
  await book(a); await book(b);
  const invite=async (page,name)=>{
    await a.getByText('Invitar · '+name,{exact:true}).click({timeout:6000});
    await page.getByText('Unirse · Sol',{exact:true}).click({timeout:6000});
  };
  const barrier=async n=>{
    await a.evaluate(n=>quyca.ctx.net.send('barrier',n),n);
    for(const page of [b,c]) await wait(page,n=>window.wire.some(m=>m.type==='barrier' && m.data===n),n);
  };
  const syncCount=()=>b.evaluate(()=>window.wire.filter(m=>m.data.op==='sync').length);
  await invite(b,'Mar');
  await wait(a,()=>window.wire.some(m=>m.data.op==='here' && m.delivered));
  await click(b,'close');
  await wait(a,()=>window.wire.some(m=>m.data.op==='leave' && m.delivered));
  await barrier(1);
  const before=await syncCount();
  assert.ok(before>0);
  await a.waitForTimeout(1900); // Dos intervalos de sincronización, transporte aún abierto.
  await barrier(2);
  assert.equal(await syncCount(),before);
  assert.equal(await c.evaluate(()=>quyca.ctx.inventory.stay),null);
  assert.deepEqual(await c.evaluate(()=>window.wire.filter(m=>m.type!=='barrier')),[]);
  console.log('Tercero sin llave aislado, revocación confirmada entre barreras');
  await b.locator('.interiors-act').click();
  await invite(b,'Mar');
  await wait(a,()=>document.querySelector('.interiors-dorm').innerText.includes('Invitados: 1'));
  await click(a,'start');
  await wait(a,()=>window.cues[0]?.signal);
  await book(c);
  await wait(a,()=>performance.timeOrigin+performance.now()-window.cues[0].start>=9650);
  await invite(c,'Luna');
  await wait(c,()=>window.wire.some(m=>m.data.op==='sync' && m.delivered));
  const late=await c.evaluate(()=>window.wire.find(m=>m.data.op==='sync').data.fromMs);
  assert.ok(late>=9500 && late<12000,`Admisión tardía a ${late} ms`);
  await wait(a,()=>window.departed && !quyca.ctx.peers.size);
  const loss=await a.evaluate(()=>window.departed-window.cues.find(e=>e.kind==='bags').start);
  assert.ok(loss>=0 && loss<350,`Salida a ${loss} ms de las bolsas`);
  for(const page of [b,c]) await wait(page,()=>quyca.ctx.peers.size===1 && document.querySelector('.interiors-dorm').innerText.includes('Continuación local'));
  const logs=await Promise.all(runs.map(async({page,errors},i)=>{
    await page.waitForFunction(()=>quyca.ctx.inventory.dorm?.clue,null,{timeout:35000});
    const {wire,cues}=await page.evaluate(()=>({wire:window.wire,cues:window.cues}));
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
    assert.ok(!wire.some(m=>m.type==='interior'));
    const messages=wire.filter(m=>m.type==='dorm');
    assert.ok(messages.length>0 && messages.every(m=>m.delivered-m.received>=delays[i]-2));
    for(const {data} of messages) assert.ok(!['x','z','yaw','stay','key','hotel','unit','choice'].some(k=>k in data));
    const expected=score(2,'').filter(e=>i!==2 || e.at*1000>=late);
    assert.deepEqual(cues.map(e=>e.id),expected.map(e=>e.id));
    for(const e of cues) assert.ok(e.signal && e.audioTime>=e.time && e.signal-e.start<tolerance,JSON.stringify(e));
    return cues;
  }));
  console.log({delays,late,loss,tolerance});
  for(const {id,kind,at} of score(2,'')) {
    const events=logs.map(list=>list.find(e=>e.id===id)).filter(Boolean);
    const onset=events.map(e=>e.signal), skew=Math.max(...onset)-Math.min(...onset);
    const error=Math.max(...onset.map(t=>Math.abs(t-logs[0][0].signal-at*1000)));
    console.log(JSON.stringify({id,kind,webAudioSeconds:events.map(e=>e.time),signalMs:onset,skew,error}));
    assert.ok(skew<=tolerance && error<=tolerance,`Desfase en ${id}: ${skew} ms; error ${error} ms`);
  }
} finally { await Promise.all(runs.map(r=>r.close())); }
