import { createUserIdentity, joinRoom } from 'trystero';
import { interval, sample } from './pose.js';
import { destino, mensaje, nombre, recibir, zona } from './publico.js';

// Una plaza regional permanece abierta incluso durante los cambios de sector.
// Ningún visitante entra en ctx.peers, el conjunto de compañeros de confianza.
export function plaza(ctx,label,ocultos,estado,{unir=joinRoom,ahora=()=>performance.now(),
  limite=matchMedia('(pointer: coarse)').matches?10:20}={}) {
  const salas=new Map(), conexiones=new Set(), vistos=ctx.visitantes;
  const region=ctx.world.region??'isla', identidad=createUserIdentity();

  let activa=0, fin=false, celda, llenas=0, cambio=0, proxima=0, rotar=0, espera=30000;
  ctx.net.publico=region;
  // Presupuesto compartido entre sectores. Un cruce de sala no es un alta nueva.
  let cupos=limite, recarga=ahora();
  function admitir(id,t) {
    if([...salas.values()].some(s=>s.links.has(id))) return true;
    cupos=Math.min(limite,cupos+(t-recarga)/500);
    recarga=t;
    if(cupos<1) return false;
    cupos--;return true;
  }
  // Contar también las negociaciones con descripción remota, no las ofertas vacías.
  class Conexion extends (globalThis.RTCPeerConnection??Object) {
    async setRemoteDescription(d) {
      if(fin || (!conexiones.has(this) && conexiones.size>=limite)) {
        this.close(); throw new Error('Sin cupo');
      }
      conexiones.add(this);
      try { await super.setRemoteDescription(d); } catch(e) { this.close(); throw e; }
    }
    close() { conexiones.delete(this); super.close(); }
  }
  function quitar(s,id) {
    const l=s.links.get(id);
    if(!l) return;
    s.links.delete(id); l.pc?.close();
    l.pc?.dispatchEvent(new Event('connectionstatechange'));
  }
  function block(id) {
    if(ocultos.size>=512) ocultos.delete(ocultos.values().next().value);
    ocultos.add(id); vistos.delete(id);
    for(const s of salas.values()) quitar(s,id);
  }
  function salir(s) {
    salas.delete(s.key); s.cerrada=true; s.links.clear();
    return s.room.leave().catch(()=>{});
  }
  function abrir(key) {
    if(salas.has(key)) return salas.get(key);
    // La negociación de identidad supera 256 bytes. Solo pose admite datos de juego.
    const room=unir({appId:'quyca/publico/v1/'+region+(ctx.test?ctx.drive?'/prueba':'/lab':''),identity:()=>identidad,
      maxUsers:key==='todos'?10:limite,maxReceiveBytes:4096,rtcPolyfill:Conexion,
      relayConfig:{urls:['wss://nos.lol','wss://relay.snort.social','wss://freelay.sovbit.host'],redundancy:3,warnOnRelayFailure:false}},key);
    const canal=room.makeAction('pose');
    const s={key,room,canal,links:new Map(),inicio:ahora(),llena:0};
    salas.set(key,s);
    room.onError(({code})=>{if(ctx.test) s.error=code;if(code==='room-full') s.llena=ahora()+20000});
    room.onPeerJoin(({userId:id,peerId})=>{
      const pc=room.getPeers()[peerId]?.connection;
      if(fin || s.cerrada || ocultos.has(id) || s.links.has(id)) return pc?.close();
      const t=ahora();
      if(!admitir(id,t)) {
        pc?.close();pc?.dispatchEvent(new Event('connectionstatechange'));return;
      }
      s.links.set(id,{pc,peerId,q:[],visto:t,enviado:-Infinity,inicio:t,n:0});
    });
    room.onPeerLeave(({userId:id,peerId})=>{if(s.links.get(id)?.peerId===peerId) s.links.delete(id)});
    canal.onReceive(({userId:id,peerId,metadata,byteLength,kind})=>{
      const l=s.links.get(id), t=ahora();
      if(!l || l.peerId!==peerId || fin || s.cerrada) return false;
      if(t-l.inicio>=1000) {l.inicio=t;l.n=0}
      if(kind!=='message' || metadata!=null || byteLength>256 || ++l.n>24) {block(id);return false}
      return true;
    });
    canal.onMessage((raw,{userId:id,peerId})=>{
      const l=s.links.get(id), t=ahora();
      if(!l || l.peerId!==peerId || fin || s.cerrada) return;
      if(!recibir(l,raw,t)) return block(id);
      l.visto=t;
    });
    return s;
  }
  function organizar(t) {
    const base=abrir('todos'), anterior=celda;
    celda=zona(ctx.player,celda);
    if(anterior!==celda) {llenas=0;cambio=t}
    // Una sala llena puede dejar de admitir sin anunciar las salidas.
    // Volver a solicitar plaza incluso si el sector aún tiene compañía.
    if(base.llena && !base.links.size && t>=base.llena) {
      salir(base); proxima=t+1000+Math.random()*4000; return;
    }
    const n=base.llena>t?9:base.links.size;
    if(n>=8) activa=t+20000;
    const demanda=activa>t?9:n;
    if(demanda<8) llenas=0;
    const actual=abrir(destino(celda,demanda,llenas));
    if(actual!==base && actual.llena>t && llenas<2 && t-cambio>5000) {llenas++;cambio=t;return}
    if(llenas && t-cambio>60000) {llenas--;cambio=t;return}
    for(const s of salas.values()) if(s!==base && s!==actual &&
      (t-actual.inicio>12000 || salas.size>3 ||
        (actual.links.size && [...s.links].every(([id,l])=>!l.q.length ||
          actual.links.get(id)?.q.length || base.links.get(id)?.q.length)))) salir(s);
    if(conexiones.size>=limite && t>rotar) {
      rotar=t+12000;
      const opciones=[];
      for(const s of salas.values()) for(const [id,l] of s.links) {
        const p=l.q.at(-1);
        if(p) opciones.push({s,id,d:Math.hypot(ctx.player.x-p.x,ctx.player.z-p.z)+Math.random()*10});
      }
      const peor=opciones.sort((a,b)=>b.d-a.d)[0];
      if(peor) quitar(peor.s,peor.id);
    }
    if(vistos.size) {espera=30000; base.inicio=t}
    else if(t-base.inicio>espera) {
      salir(base); espera=Math.min(180000,espera*1.7); proxima=t+1000+Math.random()*5000;
    }
  }
  const limpio=nombre(label);
  function update() {
    const t=ahora(), p=ctx.player;
    if(t>=proxima) {
      proxima=t+1000;
      try { organizar(t); } catch { proxima=t+espera+Math.random()*5000; }
    }
    const presentes=new Map();
    for(const s of salas.values()) for(const [id,l] of s.links) {
      if(t-l.visto>8000) {quitar(s,id);continue}
      const otro=l.q.at(-1);
      if(otro && t-l.visto<4000 && (!presentes.has(id) || presentes.get(id).visto<l.visto)) presentes.set(id,l);
      if(l.pendiente || t-l.enviado<interval(p,l.last,otro)) continue;
      l.enviado=t;l.last={...p};l.pendiente=true;
      s.canal.send(mensaje(p,limpio),{target:id}).catch(()=>quitar(s,id)).finally(()=>l.pendiente=false);
    }
    vistos.clear();
    for(const [id,l] of presentes) vistos.set(id,{...sample(l.q,t)});
    estado(vistos.size?'ok':'local');
  }
  return {update,block,publico:true,leave(){
    fin=true;delete ctx.net.publico;vistos.clear();
    const salidas=[...salas.values()].map(salir);
    for(const pc of conexiones) pc.close();
    return Promise.all(salidas);
  },...(ctx.test?{salas,conexiones}:{})};
}
