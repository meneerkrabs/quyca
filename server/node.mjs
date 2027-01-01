import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { createHmac, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { Mundo } from './mundo.mjs';

export async function servir({origin,port,proxy=false,limite=6}) {
  const mundo=new Mundo(), sockets=new Map(), cuentas=new Map(), sal=randomBytes(32);
  const ws=new WebSocketServer({noServer:true,maxPayload:256,perMessageDeflate:false});
  const http=createServer({headersTimeout:5000,requestTimeout:8000},(req,res)=>{
    res.writeHead(req.url==='/salud'?200:404); res.end();
  });
  http.maxConnections=300;
  http.on('upgrade',(req,socket,head)=>{
    const ip=proxy?req.headers['x-real-ip']:socket.remoteAddress;
    if(!origin || req.headers.origin!==origin || req.url!=='/mundo' || !isIP(ip)) return socket.destroy();
    const clave=createHmac('sha256',sal).update(ip).digest('hex');
    if((cuentas.get(clave)??0)>=limite) return socket.destroy();
    ws.handleUpgrade(req,socket,head,s=>{
      const p=mundo.alta(Date.now());
      if(!p) return s.terminate();
      cuentas.set(clave,(cuentas.get(clave)??0)+1);
      sockets.set(s,p);
      let fichas=20, antes=performance.now();
      s.on('error',()=>s.terminate());
      s.on('close',()=>{
        mundo.jugadores.delete(p); sockets.delete(s);
        const n=cuentas.get(clave)-1;
        if(n) cuentas.set(clave,n); else cuentas.delete(clave);
      });
      s.on('message',(data,bin)=>{
        const ahora=performance.now();
        fichas=Math.min(20,fichas+(ahora-antes)*.015)-1; antes=ahora;
        try {
          if(bin || fichas<0 || !mundo.recibe(p,JSON.parse(data.toString()),Date.now())) s.terminate();
        } catch { s.terminate(); }
      });
    });
  });
  const timer=setInterval(()=>{
    const t=Date.now(); mundo.prepara(t);
    for(const [s,p] of sockets) {
      if(t-p.ultimo>10000 || s.bufferedAmount>32768) s.terminate();
      else if(p.fila && !s.bufferedAmount) s.send(JSON.stringify(mundo.vista(p)));
      else if(s.bufferedAmount && (p.lento??=t)<t-2000) s.terminate();
      if(!s.bufferedAmount) delete p.lento;
    }
  },100).unref();
  http.on('close',()=>{clearInterval(timer);for(const s of sockets.keys()) s.terminate();ws.close();});
  http.listen(port,'127.0.0.1'); await once(http,'listening'); return http;
}
if(import.meta.main) await servir({origin:process.env.ORIGIN,port:Number(process.env.PORT??8787),proxy:process.env.PROXY==='1'});
