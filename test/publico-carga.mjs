// Medición local sin cargar los relés: un cliente y N ecos WebRTC en la misma página.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { serve } from '../scripts/serve.mjs';
const paquete=await build({entryPoints:['src/net/plaza.js'],bundle:true,write:false,globalName:'red'});
const browser=await chromium.launch({channel:'chrome',args:['--use-mock-keychain']});
const srv=await serve();
try {
  for(const n of [5,10,20]) {
    const page=await browser.newPage();
    await page.route(srv.url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto(srv.url);
    await page.addScriptTag({content:paquete.outputFiles[0].text});
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.evaluate(async n=>{
      const ctx={test:true,world:{},visitantes:new Map(),net:{},
        player:{x:0,y:0,z:0,yaw:0,speed:4,mode:'voet'}};
      const pcs=[],canales=[];
      for(let i=0;i<n;i++) {
        const a=new RTCPeerConnection(),b=new RTCPeerConnection();
        pcs.push(a,b);
        a.onicecandidate=e=>{if(e.candidate) b.addIceCandidate(e.candidate)};
        b.onicecandidate=e=>{if(e.candidate) a.addIceCandidate(e.candidate)};
        b.ondatachannel=({channel})=>channel.onmessage=e=>channel.send(e.data);
        const canal=a.createDataChannel('pose');canales.push(canal);
        const abierto=new Promise(resolve=>canal.onopen=resolve);
        await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);
        await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);
        await abierto;
      }
      function unir(_,key) {
        let acepta,recibe;
        return {onError(){},onPeerLeave(){},getPeers:()=>({}),onPeerJoin(f){
          canales.forEach((c,i)=>{
            if((i<7)!==(key==='todos')) return;
            const meta={userId:String(i),peerId:String(i)};
            f(meta);c.onmessage=({data})=>{
              if(acepta({...meta,kind:'message',byteLength:data.length})) recibe(data,meta);
            };
          });
        },makeAction:()=>({onReceive:f=>acepta=f,onMessage:f=>recibe=f,
          async send(raw,{target}){canales[target].send(raw)}})};
      }
      // Fijar el reparto entre plaza y sector para medir con N conexiones estables.
      const sesion=red.plaza(ctx,'Viajera 482',new Set(),()=>{},{unir});
      sesion.update();if(n>7) sesion.salas.get('todos').llena=Infinity;
      setInterval(()=>{ctx.player.x=12*Math.sin(performance.now()/3000);sesion.update()},16);
      window.medida=async()=>{
        let tx=0,rx=0;
        for(let i=0;i<pcs.length;i+=2) (await pcs[i].getStats()).forEach(s=>{
          if(s.type==='data-channel'){tx+=s.bytesSent;rx+=s.bytesReceived}
        });
        return {tx,rx,n:ctx.visitantes.size,t:performance.now()};
      };
    },n);
    await page.waitForTimeout(2500);
    const cpu=async()=> (await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
    const a=await page.evaluate(()=>medida()),inicio=await cpu();
    await page.waitForTimeout(10000);
    const fin=await cpu(),b=await page.evaluate(()=>medida());
    assert.equal(a.n,n);assert.equal(b.n,n);
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize}=await cdp.send('Runtime.getHeapUsage');
    const dt=b.t-a.t;
    console.log({n,subida:(b.tx-a.tx)/dt,bajada:(b.rx-a.rx)/dt,cpu:100000*(fin-inicio)/dt,heapMB:usedSize/1e6});
    await page.close();
  }
} finally {await browser.close();srv.close()}
