// Una cabina de juego por tramo y sentido. El anfitrión atiende incluso desde la isla.
const tipo='cable:bolivar:2';
const valido = x => typeof x==='string' && x.length>0 && x.length<=128;
const adyacente = (a,b) => [a,b].every(n=>Number.isInteger(n) && n>=0 && n<=3) && Math.abs(a-b)===1;
export const duracion=8000;

export function servicio({net,peers,player}) {
  const jefe=()=>net.hostId ?? net.id;
  let host=jefe(), solicitud=null, viaje=null, anden=0, aviso='', silencio=0, pulso=0;
  const cabinas=new Map();
  // Un ofrecimiento no ocupa plaza. Guardamos también las cancelaciones
  // que se adelantaron a Subir, con memoria acotada por participante.
  const intentos=new Map();
  function recordar(id,intento,estado) {
    const lista=intentos.get(id) ?? new Map();
    lista.set(intento,estado);
    if(lista.size>16) lista.delete(lista.keys().next().value);
    intentos.set(id,lista);
  }
  function limpiar(motivo='') {
    solicitud=viaje=null;
    aviso=motivo;
  }
  function elegir() {
    if(host===jefe()) return;
    host=jefe(); cabinas.clear(); intentos.clear();
    if(solicitud) limpiar('perdida'); // El andén solo cambia con una llegada confirmada.
  }
  function enviar(id,data) {
    if(id===net.id) recibir({from:id,type:tipo,data});
    else net.direct?.(id,tipo,data);
  }
  function publicar(c) {
    const ids=[...c.plazas.keys()];
    if(!ids.length || c.ms===duracion) cabinas.delete(c.clave);
    c.seq++;
    for(const [id,p] of c.plazas) enviar(id,{op:'estado',intento:p.intento,a:c.a,b:c.b,cab:c.cab,seq:c.seq,ms:c.ms,ids});
  }
  function recibir({from,type,data:d}) {
    if(type!==tipo || !d || !valido(d.intento) || !adyacente(d.a,d.b) || (from!==net.id && !peers.has(from))) return;
    elegir();
    const {op,intento,a,b,cab,seq,ms,ids}=d;
    if(op==='estado' || op==='llena' || op==='anden' || op==='oferta') {
      if(from!==host || solicitud?.intento!==intento || a!==anden || b!==solicitud.b) return;
      if(op==='oferta') {
        if(!viaje && !solicitud.oferta && valido(d.oferta)) {
          solicitud.oferta=d.oferta;
          pedir('confirmar');
        }
        return;
      }
      if(op==='anden') {
        if(viaje && !viaje.ms && viaje.cab===cab) limpiar();
        return;
      }
      if(op==='llena') { if(!viaje) limpiar('llena'); return; }
      if(!solicitud.oferta || !valido(cab) || !Number.isSafeInteger(seq) || seq<=0 || !Number.isInteger(ms) || ms<0 || ms>duracion ||
         !Array.isArray(ids) || !ids.includes(net.id) || ids.length>2 || !ids.every(valido) || new Set(ids).size!==ids.length ||
         (viaje && (cab!==viaje.cab || seq<=viaje.seq || ms<viaje.ms)) || (!viaje && ms!==0)) return;
      silencio=0;
      if(ms===duracion) { anden=b; limpiar(); }
      else viaje={a,b,cab,seq,ms,ids};
      return;
    }
    if(host!==net.id) return;
    const clave=`${a}:${b}`;
    let c=cabinas.get(clave);
    const previo=intentos.get(from)?.get(intento);
    if(op==='cancelar') recordar(from,intento,{edad:0});
    if(op==='subir' || op==='confirmar') {
      if(op==='subir' && previo) return;
      if(op==='confirmar') {
        if(!previo?.oferta || previo.oferta!==d.oferta || previo.clave!==clave) return;
        recordar(from,intento,{edad:0});
      }
      if((from===net.id ? player : peers.get(from)).mode!=='voet' || c?.ms || c?.plazas.size===2 ||
         [...cabinas.values()].some(x=>x.plazas.has(from))) return enviar(from,{op:'llena',a,b,intento});
      if(op==='subir') {
        const oferta=crypto.randomUUID();
        recordar(from,intento,{oferta,clave,edad:0});
        return enviar(from,{op:'oferta',a,b,intento,oferta});
      }
      if(!c) {
        c={clave,a,b,cab:crypto.randomUUID(),seq:0,ms:0,plazas:new Map()};
        cabinas.set(clave,c);
      }
      c.plazas.set(from,{intento,edad:0});
      publicar(c);
      return;
    }
    const plaza=c?.plazas.get(from);
    if(!plaza || plaza.intento!==intento) return;
    if(op==='cancelar' && !c.ms) {
      c.plazas.delete(from); publicar(c); return;
    }
    if(c.cab!==cab) return;
    if(op==='presente') { plaza.edad=0; return; }
    if(c.ms) return;
    if(op==='bajar') {
      c.plazas.delete(from);
      enviar(from,{op:'anden',a,b,cab,intento});
    } else if(op==='partir' && from===c.plazas.keys().next().value) c.ms=1;
    else return;
    publicar(c);
  }
  function pedir(op) {
    if(solicitud) enviar(host,{...solicitud,op,cab:viaje?.cab ?? ''});
  }
  return {
    recibir,
    get viaje(){return viaje;}, get anden(){return anden;}, get aviso(){return aviso;},
    get pendiente(){return !!solicitud && !viaje;},
    reiniciar(){if(!solicitud) {anden=0; aviso='';}},
    subir(b) {
      elegir();
      if(solicitud || !adyacente(anden,b) || player.mode!=='voet') return;
      silencio=0; aviso='';
      solicitud={intento:crypto.randomUUID(),a:anden,b};
      pedir('subir');
    },
    partir(){if(viaje && !viaje.ms && viaje.ids[0]===net.id) pedir('partir');},
    bajar(){
      if(viaje?.ms) return false;
      // Si compiten dos órdenes, manda el orden de recepción en el anfitrión.
      if(viaje) { pedir('bajar'); return !viaje; }
      pedir('cancelar'); limpiar(); return true;
    },
    tick(dt) {
      elegir();
      if(solicitud && (silencio+=dt)>4500 && host!==net.id) {
        if(!viaje) pedir('cancelar');
        limpiar('perdida');
      }
      for(const [id,lista] of intentos) {
        for(const [intento,p] of lista) if((p.edad+=dt)>4500) lista.delete(intento);
        if(!lista.size || (id!==net.id && !peers.has(id))) intentos.delete(id);
      }
      pulso+=dt;
      const emitir=pulso>=250;
      if(emitir) {pulso=0; if(viaje) pedir('presente');}
      for(const c of cabinas.values()) {
        let cambio=false;
        for(const [id,p] of c.plazas) {
          if(id!==net.id && (!peers.has(id) || (p.edad+=dt)>4500)) {
            c.plazas.delete(id); cambio=true;
          }
        }
        if(c.ms) c.ms=Math.min(duracion,c.ms+dt);
        if(emitir || cambio || c.ms===duracion) publicar(c);
      }
    },
  };
}
