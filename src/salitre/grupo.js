// Cada pasajero anuncia su embarque con un identificador nuevo. La sala puede
// contener otros buses y espectadores. Al partir se cierra la lista del viaje.
export function grupo({net,peers},ruta,duracion,guardar) {
  const yo=net.id, firmas=new Map([[yo,crypto.randomUUID()]]), vistos=new Map();
  const listos=new Set([yo]), votos=new Set(), pruebas=new Set(), recibos=new Set();
  let ids=[yo], host, pausa=false, fin=false, anunciado=false, fallo=false;
  let tiempo=0, envio=0, avance=0, reloj=0;
  const manifiesto=()=>ids.map(id=>firmas.get(id));
  const guia=()=>ids.includes(net.hostId)?net.hostId:ids[0];
  const vigente=()=>net.id===yo && ids.every(id=>id===yo || (peers.has(id)&&tiempo-vistos.get(id)<=4));
  function cambiar(){
    ids=[...firmas.keys()].sort();
    listos.clear();listos.add(yo);envio=0;
  }
  function parar(){
    // Una confirmación local ya guardada sobrevive a la pérdida de fin.
    if(recibos.has(yo)){fin=true;return;}
    pausa=true;votos.clear();
  }
  function publicar(salir=false){
    if(yo==='ik')return;
    net.send('salitre:bus',{ruta,id:firmas.get(yo),grupo:manifiesto(),host:host||'',
      voto:votos.has(yo),prueba:pruebas.has(yo),guardado:recibos.has(yo),avance,fin,salir});
  }
  const puedePartir=()=>!host&&!pausa&&guia()===yo&&listos.size===ids.length&&vigente();
  function partir(){
    if(!puedePartir())return false;
    host=yo;publicar();return true;
  }
  function recibir({type,from,data:d}){
    if(type!=='salitre:bus'||pausa||fin||from===yo||!peers.has(from)||d?.ruta!==ruta||
       typeof d.id!=='string'||!/^[-a-f0-9]{36}$/.test(d.id)||!Array.isArray(d.grupo)||d.grupo.length>20||
       !Number.isFinite(d.avance)||d.avance<0||d.avance>duracion)return;
    if(host&&!firmas.has(from))return;
    if(d.salir){
      if(firmas.get(from)!==d.id)return;
      if(host)return parar();
      firmas.delete(from);vistos.delete(from);cambiar();return;
    }
    if(!host&&!d.host&&firmas.get(from)!==d.id){
      if(manifiesto().includes(d.id))return;
      firmas.set(from,d.id);cambiar();
    }
    if(firmas.get(from)!==d.id)return;
    const coincide=d.grupo.length===ids.length && ids.every((id,i)=>d.grupo[i]===firmas.get(id));
    if(!host&&!d.host)vistos.set(from,tiempo);
    if(!coincide)return;
    if(!host){
      listos.add(from);
      if(!d.host || from!==guia() || d.host!==from)return;
      host=from;envio=0;
    }
    if(d.host!==host)return;
    vistos.set(from,tiempo);
    if(!vigente())return parar();
    if(d.voto===true)votos.add(from);
    if(d.prueba===true)pruebas.add(from);
    if(d.guardado===true)recibos.add(from);
    if(from===host){
      avance=Math.max(avance,Math.min(d.avance,reloj+1));
      if(d.fin===true)anunciado=true;
    }
  }
  function tick(dt){
    if(pausa||fin)return;
    tiempo+=dt;
    if(net.id!==yo||(yo!=='ik'&&dt>4))return parar();
    if(!host){
      for(const [id,t] of vistos)if(!peers.has(id)||tiempo-t>4){
        firmas.delete(id);vistos.delete(id);cambiar();
      }
      if(yo==='ik')partir();
    }
    if(host){
      if(!vigente())return parar();
      reloj+=dt;
      if(host===yo)avance=Math.min(duracion,reloj);
      // Cada uno necesita todos los votos directos o el recorrido completo.
      // No basta con el reloj del anfitrión ni con recibir su anuncio final.
      const unanimidad=votos.size===ids.length;
      if(unanimidad||(reloj>=duracion&&avance>=duracion))pruebas.add(yo);
      if(pruebas.size===ids.length&&!recibos.has(yo)&&!fallo){
        const prueba={ruta,grupo:manifiesto(),motivo:unanimidad?'unanimidad':'tiempo'};
        if(guardar(prueba)){recibos.add(yo);envio=0;}
        else fallo=true;
      }
      // El anfitrión solo emite fin cuando todos pueden recuperar la llegada.
      fin=recibos.has(yo)&&(host===yo?recibos.size===ids.length:anunciado);
    }
    envio-=dt;
    if(envio<=0||fin){publicar();envio=.35;}
  }
  return {tick,recibir,partir,
    votar(){if(!pausa&&!fin&&vigente()&&avance>0){votos.add(yo);publicar();}},
    salir(){if(!fin)publicar(true);parar();},
    reintentar(){fallo=false;},get fallo(){return fallo;},
    get ids(){return ids;},get puedePartir(){return puedePartir();},
    get pausa(){return pausa;},get votos(){return votos.size;},get vote(){return votos.has(yo);},
    get avance(){return avance;},get fin(){return fin;},get listos(){return listos.size;}
  };
}
