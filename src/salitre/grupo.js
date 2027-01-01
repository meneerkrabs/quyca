// Una sala reserva un bus. Cada embarque tiene un identificador nuevo por persona.
// La propuesta es dormir hasta el final de ESTA salida con ESTA lista exacta.
export function grupo({net,peers},ruta,duracion) {
  const yo=net.id, host=net.hostId??yo;
  const lista=()=>[yo,...peers.keys()].sort();
  const ids=lista(), firmas=new Map([[yo,crypto.randomUUID()]]), vistos=new Map();
  const votos=new Set(), listos=new Set([yo]);
  let pausa=false, avance=0, tiempo=0, envio=0, anunciado=false, fin=false, enMarcha=0;
  const misma=()=>yo===net.id && host===(net.hostId??yo) && JSON.stringify(ids)===JSON.stringify(lista());
  const clave=()=>firmas.size===ids.length ? ids.map(i=>firmas.get(i)).join(':') : '';
  function parar() { pausa=true; votos.clear(); }
  function publicar(salir=false) {
    if(ids.length===1)return;
    net.send('salitre:bus',{ruta,id:firmas.get(yo),grupo:clave().split(':'),voto:votos.has(yo),avance,fin,salir});
  }
  function recibir({type,from,data:d}) {
    if(type!=='salitre:bus'||pausa||fin||from===yo||!ids.includes(from)||d?.ruta!==ruta||
       typeof d.id!=='string'||!/^[-a-f0-9]{36}$/.test(d.id)||!Array.isArray(d.grupo)||
       !Number.isFinite(d.avance)||d.avance<0||d.avance>duracion)return;
    if(!misma() || (firmas.has(from)&&firmas.get(from)!==d.id))return parar();
    if(d.salir) { if(firmas.has(from))parar(); return; }
    firmas.set(from,d.id);
    if(!clave()||!ids.every((id,i)=>d.grupo[i]===firmas.get(id))||ids.length!==d.grupo.length)return;
    listos.add(from); vistos.set(from,tiempo);
    if(d.voto===true)votos.add(from);
    if(from===host && listos.size===ids.length) {
      // El reloj solo puede avanzar al ritmo de la maqueta, nunca por reloj de pared remoto.
      if(d.avance<duracion && d.avance>=avance && d.avance<=enMarcha+2)avance=d.avance;
      if(d.fin===true)anunciado=true;
    }
    // Los votos directos pueden llegar después del anuncio del anfitrión.
    if(anunciado && votos.size===ids.length)fin=true;
  }
  function tick(dt) {
    if(pausa||fin)return;
    tiempo+=dt;
    if(!misma()||(ids.length>1&&dt>4)||[...vistos.values()].some(t=>tiempo-t>4))return parar();
    if(listos.size===ids.length)enMarcha+=dt;
    if(anunciado && enMarcha>=duracion)fin=true;
    if(listos.size===ids.length && yo===host) {
      avance=Math.min(duracion,avance+dt);
      fin=avance>=duracion || votos.size===ids.length;
    }
    envio-=dt;
    if(envio<=0||fin){publicar();envio=.35;}
  }
  return {ids,tick,recibir,
    votar(){if(!pausa&&!fin&&misma()&&avance>0){votos.add(yo);publicar();}},
    salir(){if(!fin)publicar(true);parar();},
    get pausa(){return pausa;}, get votos(){return votos.size;},get vote(){return votos.has(yo);},
    get avance(){return avance;},get fin(){return fin;},get listos(){return listos.size;}
  };
}
