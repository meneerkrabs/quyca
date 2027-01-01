// Un navegador central y otro con los extremos de prueba. Sin tráfico de señalización externo.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { build } from 'esbuild';
const srv=await serve(), instancias=[];
const bundle=await build({stdin:{contents:`export * from './src/net/publico.js'`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'protocolo'});
try {
  for(let i=0;i<2;i++) {
    const b=await chromium.launch({channel:'chrome',args:['--use-mock-keychain','--enable-precise-memory-info']});
    instancias.push(b);
  }
  const [a,b]=await Promise.all(instancias.map(async browser=>{
    const p=await browser.newPage();await p.goto(srv.url+'p2p/?test');
    await p.addScriptTag({content:bundle.outputFiles[0].text});
    await p.evaluate(()=>{
      window.pares=[];
      window.abrir=async oferta=>{
        const pc=new RTCPeerConnection({iceServers:[]}), link={q:[],pc};pares.push(link);
        function activar(c) {
          link.c=c;
          c.onmessage=e=>{if(!protocolo.recibir(link,e.data,performance.now())) throw Error('pose')};
          c.onopen=()=>setInterval(()=>{
            const x=200+Math.sin(performance.now()/1000);
            c.send(protocolo.mensaje({...lab.ctx.player,x},'Viajera 482'));
          },100);
        }
        if(oferta) {pc.ondatachannel=e=>activar(e.channel);await pc.setRemoteDescription(oferta)}
        else activar(pc.createDataChannel('pose'));
        const listo=new Promise(ok=>pc.onicecandidate=e=>{if(!e.candidate) ok()});
        await pc.setLocalDescription();await listo;return pc.localDescription.toJSON();
      };
    });return p;
  }));
  const cdp=await a.context().newCDPSession(a);await cdp.send('Performance.enable');
  const medir=async()=>{
    const {metrics}=await cdp.send('Performance.getMetrics');
    const datos=Object.fromEntries(metrics.map(m=>[m.name,m.value]));
    const bytes=await a.evaluate(async()=>{
      let tx=0,rx=0;
      for(const {pc} of pares) (await pc.getStats()).forEach(m=>{
        if(m.type==='data-channel') {tx+=m.bytesSent;rx+=m.bytesReceived}
      });
      return {tx,rx};
    });
    return {...bytes,...datos};
  };
  let total=0;
  for(const n of [5,10,20]) {
    while(total<n) {
      const oferta=await a.evaluate(()=>abrir());
      const respuesta=await b.evaluate(o=>abrir(o),oferta);
      await a.evaluate(r=>pares.at(-1).pc.setRemoteDescription(r),respuesta);total++;
    }
    await a.waitForFunction(()=>pares.every(l=>l.q.length));
    const ini=await medir();await a.waitForTimeout(10000);const fin=await medir();
    await cdp.send('HeapProfiler.collectGarbage');const gc=await medir();
    const d=fin.Timestamp-ini.Timestamp;
    console.log({n,d,subida:(fin.tx-ini.tx)/d/1000,bajada:(fin.rx-ini.rx)/d/1000,cpu:100*(fin.TaskDuration-ini.TaskDuration)/d,heapMB:gc.JSHeapUsedSize/1e6});
  }
} finally {await Promise.all(instancias.map(b=>b.close()));srv.close()}
