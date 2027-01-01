const tomas=[
  ['isla','San Andrés','88001'],
  ['lago','Bogotá · Simón Bolívar','simon-bolivar'],
  ['via','Salento · Quindío','4.636,-75.574'],
  ['centro','Cartagena','10.426,-75.551'],
  ['luna','San Andrés · Spratt Bight','88001'],
];

export function paisaje(panel,t,viajar) {
  const fondo=document.createElement('div');
  fondo.className='paisaje';
  fondo.innerHTML=`<img alt="" src="./tomas/isla.jpg">
    <div class="pie"><button class="destino"></button><button class="pausa"></button>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>`;
  panel.append(fondo);
  const destino=fondo.querySelector('.destino'), pausa=fondo.querySelector('.pausa');
  function rotulo(i) {
    const [,nombre,id]=tomas[i];
    destino.textContent=nombre;
    destino.ariaLabel=t('Reis naar ','Viajar a ')+nombre;
    destino.onclick=()=>viajar({id,nombre,playa:id==='88001'});
  }
  rotulo(0);
  const red=navigator.connection, reducir=matchMedia('(prefers-reduced-motion: reduce)');
  const cancelar=new AbortController(), {signal}=cancelar;
  let detenido=false, actual, siguiente, descarga, indice=0, fundido;
  function soltar(v) {
    v.pause();
    URL.revokeObjectURL(v.src);
    v.removeAttribute('src');
    v.load();
    v.remove();
  }
  function cerrar() {
    fija();
    fondo.querySelector('img').removeAttribute('src');
  }
  function fija() {
    if (signal.aborted) return;
    cancelar.abort();
    descarga?.abort();
    clearTimeout(fundido);
    fondo.querySelectorAll('video').forEach(soltar);
    rotulo(0);
    pausa.hidden=pausa.disabled=true;
  }
  const quieto=()=>detenido || document.hidden || signal.aborted;
  // Un único fetch en curso. El siguiente no empieza hasta recibir playing.
  async function cargar() {
    if (quieto() || descarga || siguiente) return;
    const pedido=descarga=new AbortController();
    try {
      const res=await fetch(`./tomas/${tomas[indice][0]}.mp4`,{signal:pedido.signal,priority:'low'});
      if (!res.ok) throw Error(res.status);
      const datos=await res.blob();
      if (pedido.signal.aborted) return;
      const v=siguiente=document.createElement('video');
      v.dataset.toma=tomas[indice][0];
      v.muted=v.playsInline=true;
      v.ariaHidden='true';
      v.preload='auto';
      v.addEventListener('error',fija,{signal});
      v.addEventListener('playing',()=>{
        if (v!==siguiente || quieto()) return;
        const anterior=actual;
        actual=v; siguiente=null;
        rotulo(indice);
        indice=(indice+1)%tomas.length;
        v.classList.add('visible');
        if (anterior) fundido=setTimeout(()=>soltar(anterior),950);
        cargar();
      },{signal});
      v.addEventListener('timeupdate',()=>{if(v===actual) avanzar();},{signal});
      v.src=URL.createObjectURL(datos);
      fondo.append(v);
      avanzar();
    } catch { if (!pedido.signal.aborted) fija(); }
    finally { if (descarga===pedido) descarga=null; }
  }
  function reproducir(v) {
    if (v.paused && !v.ended) v.play().catch(()=>{if(!quieto() && v.isConnected) fija();});
  }
  function avanzar() {
    if (!quieto() && siguiente && (!actual || actual.duration-actual.currentTime<1.15)) reproducir(siguiente);
  }
  function sincronizar() {
    if (reducir.matches || red?.saveData || ['slow-2g','2g','3g'].includes(red?.effectiveType)) return fija();
    pausa.textContent=detenido?'▶':'Ⅱ';
    pausa.ariaLabel=detenido?t('Afspelen','Reproducir'):t('Pauzeren','Pausar');
    if (quieto()) {
      descarga?.abort();
      descarga=null;
      fondo.querySelectorAll('video').forEach(v=>v.pause());
    } else {
      if (actual) reproducir(actual);
      avanzar();
      cargar();
    }
  }
  pausa.onclick=()=>{detenido=!detenido;sincronizar();};
  document.addEventListener('visibilitychange',sincronizar,{signal});
  reducir.addEventListener('change',sincronizar,{signal});
  red?.addEventListener?.('change',sincronizar,{signal});
  sincronizar();
  return cerrar;
}
