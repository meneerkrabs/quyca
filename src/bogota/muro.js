const ancho=32, alto=18, clave='quyca.muro.v1';
const tintas=['#f7e9d2','#183354','#ed5146','#ffba28','#079081','#7851c5'];
export const blanco='0'.repeat(ancho*alto);

export function leer(dato) {
  if (dato===null) return blanco;
  if (dato.length!==blanco.length || /[^0-5]/.test(dato)) throw Error('Muro inválido');
  return dato;
}

export function pintar(base,x,y,color,forma) {
  const celdas=[...base], radio=forma ? 3 : 0;
  for(let i=-radio;i<=radio;i++) for(let j=-radio;j<=radio;j++) {
    if(x+i<0 || x+i>=ancho || y+j<0 || y+j>=alto) continue;
    if(forma===1 ? i*i+j*j>10 : Math.abs(i)+Math.abs(j)>radio) continue;
    celdas[(y+j)*ancho+x+i]=color;
  }
  return celdas.join('');
}

export function taller({t,drive},panel,volver) {
  const vista=document.createElement('dialog');
  vista.className='muro';
  vista.setAttribute('aria-labelledby','muro-titulo');
  vista.innerHTML=`<style>
    .plaza-hud .muro{margin:auto;padding:16px 8px;max-width:96vw;max-height:96dvh;overflow:auto;background:#14343c;text-align:center;pointer-events:auto}
    .muro::backdrop{background:#10292de0}
    .muro strong{font-size:20px;color:#ffda8b}
    .muro canvas{display:block;width:min(84vh,85vw,800px);height:auto;margin:14px auto;touch-action:none;cursor:crosshair;box-shadow:0 5px #ad8260}
    .muro nav{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;margin:9px auto}
    .muro button{border:none;border-radius:10px;padding:6px 10px;min-width:44px;color:white;font:inherit;background:#305764}
    .muro button[aria-pressed=true]{box-shadow:inset 0 0 0 3px #fff}
    .muro button:disabled{opacity:.55}
    .muro :focus-visible{outline:2px solid #ffc852;outline-offset:2px}
    .muro output{color:#ffda8b}
  </style><strong id="muro-titulo">${t('Oefenmuur','Muro de práctica')}</strong><br>
    ${t('Fictieve plek in het spel waar je mag schilderen.','Espacio ficticio del juego donde puedes pintar.')}
    <canvas width="960" height="540" tabindex="0" role="application" aria-labelledby="muro-titulo" aria-describedby="muro-ayuda muro-cursor"></canvas>
    <div id="muro-cursor" aria-live="polite" aria-atomic="true"></div>
    <span id="muro-ayuda">${t('Sleep of gebruik de pijlen en spatie.','Arrastra o usa las flechas y la barra espaciadora.')}</span>
    <nav></nav><nav></nav><nav><button>${t('Ongedaan maken','Deshacer')}</button><button>${t('Alles wissen','Borrar todo')}</button><button>${t('Terug','Volver a la plaza')}</button></nav>
    <output role="status">${t('Alleen in deze browser','Solo en este navegador')}</output>
    <button class="muro-reintentar" hidden>${t('Opnieuw opslaan','Reintentar guardado')}</button>`;
  const cursor=vista.querySelector('#muro-cursor'), reintentar=vista.querySelector('.muro-reintentar');
  const nombres=[t('Gum','Borrador'),t('Blauw','Azul'),t('Rood','Rojo'),t('Geel','Amarillo'),t('Groen','Verde'),t('Paars','Violeta')];
  const lienzo=vista.querySelector('canvas'), g=lienzo.getContext('2d'), aviso=vista.querySelector('output');
  const [colores,formas,acciones]=vista.querySelectorAll('nav');
  const [deshacer,borrar,salir]=acciones.children;
  const historial=[];
  let dibujo=blanco, protegido=false, x=16,y=9,color=1,forma=0,trazo=null;
  try { dibujo=leer(localStorage.getItem(clave)); }
  catch {
    protegido=true;
    aviso.textContent=t('Lezen mislukt. Tijdelijke muur.','No se pudo leer el diseño. Muro temporal.');
  }
  function mostrar() {
    for(let i=0;i<dibujo.length;i++) {
      g.fillStyle=tintas[dibujo[i]];
      g.fillRect(i%ancho*30,Math.floor(i/ancho)*30,30,30);
    }
    g.fillStyle='#77422620';
    for(let j=0;j<alto;j++) {
      g.fillRect(0,j*30,960,2);
      for(let i=j%2;i<ancho;i+=2) g.fillRect(i*30,j*30,2,30);
    }
    if(lienzo.matches(':focus-visible') && !trazo) {
      g.strokeStyle='white'; g.lineWidth=6; g.strokeRect(x*30+4,y*30+4,22,22);
      g.strokeStyle='black'; g.lineWidth=2; g.strokeRect(x*30+4,y*30+4,22,22);
    }
    deshacer.disabled=!historial.length;
    borrar.disabled=dibujo===blanco;
    if(!trazo) {
      const celda=Number(dibujo[y*ancho+x]);
      const tinta=celda ? nombres[celda] : t('Onbeschilderd','Sin pintar');
      const texto=t(`Rij ${y+1}, kolom ${x+1}: ${tinta}`,`Fila ${y+1}, columna ${x+1}: ${tinta}`);
      if(cursor.textContent!==texto) cursor.textContent=texto;
    }
  }
  function guardar() {
    mostrar();
    if(protegido || trazo) return;
    try {
      localStorage.setItem(clave,dibujo);
      reintentar.hidden=true;
      aviso.textContent=t('In deze browser opgeslagen','Guardado solo en este navegador');
    } catch {
      aviso.textContent=t('Niet opgeslagen. Tijdelijke muur.','No se pudo guardar. Muro temporal.');
      reintentar.hidden=false;
    }
  }
  reintentar.onclick=()=>{
    guardar();
    if(reintentar.hidden) lienzo.focus();
  };
  function registrar(antes) {
    if(antes!==dibujo) {
      historial.push(antes);
      if(historial.length>40) historial.shift();
      guardar();
    } else mostrar();
  }
  function opciones(nav,nombres,activo,elegir) {
    nombres.forEach((nombre,i)=>{
      const boton=document.createElement('button');
      boton.setAttribute('aria-label',nombre);
      boton.setAttribute('aria-pressed',i===activo);
      if(nav===colores) boton.style.background=tintas[i];
      else boton.textContent=nombre;
      boton.onclick=()=>{
        if(trazo) return;
        elegir(i);
        for(const b of nav.children) b.setAttribute('aria-pressed',b===boton);
      };
      nav.append(boton);
    });
  }
  opciones(colores,nombres,color,i=>color=i);
  opciones(formas,[t('Penseel','Pincel'),t('Cirkel','Círculo'),t('Ruit','Rombo')],forma,i=>forma=i);
  deshacer.onclick=()=>{
    if(trazo || !historial.length) return;
    dibujo=historial.pop(); guardar();
    lienzo.focus();
  };
  borrar.onclick=()=>{
    if(trazo || !confirm(t('Hele muur wissen?','¿Borrar todo el diseño?'))) return;
    const antes=dibujo;
    dibujo=blanco; registrar(antes);
  };
  function punto(e) {
    const r=lienzo.getBoundingClientRect();
    return [Math.floor((e.clientX-r.left)*ancho/r.width),Math.floor((e.clientY-r.top)*alto/r.height)];
  }
  lienzo.onpointerdown=e=>{
    if(trazo || e.button!==0) return;
    lienzo.setPointerCapture(e.pointerId);
    trazo={id:e.pointerId,antes:dibujo};
    [x,y]=punto(e);
    dibujo=pintar(dibujo,x,y,color,forma); mostrar();
  };
  lienzo.onpointermove=e=>{
    if(trazo?.id!==e.pointerId) return;
    const [a,b]=punto(e);
    if(a<0 || b<0 || a>=ancho || b>=alto) return;
    const n=Math.max(Math.abs(a-x),Math.abs(b-y));
    if(forma) dibujo=pintar(trazo.antes,a,b,color,forma);
    else for(let i=1;i<=n;i++) dibujo=pintar(dibujo,Math.round(x+(a-x)*i/n),Math.round(y+(b-y)*i/n),color,0);
    x=a; y=b; mostrar();
  };
  lienzo.onpointerup=lienzo.onpointercancel=lienzo.onlostpointercapture=e=>{
    if(trazo?.id!==e.pointerId) return;
    const {antes}=trazo;
    trazo=null;
    if(e.type!=='pointerup') dibujo=antes;
    registrar(antes);
  };
  lienzo.onfocus=lienzo.onblur=mostrar;
  lienzo.onkeydown=e=>{
    if(trazo) return;
    const antes=dibujo;
    switch(e.code) {
      case 'ArrowLeft': x=Math.max(0,x-1); break;
      case 'ArrowRight': x=Math.min(ancho-1,x+1); break;
      case 'ArrowUp': y=Math.max(0,y-1); break;
      case 'ArrowDown': y=Math.min(alto-1,y+1); break;
      case 'Space': case 'Enter': dibujo=pintar(dibujo,x,y,color,forma); break;
      default: return;
    }
    e.preventDefault(); e.stopPropagation(); registrar(antes);
  };
  salir.onclick=volver;
  vista.oncancel=e=>{ e.preventDefault(); if(vista.open) volver(); };
  panel.append(vista);
  drive.resetInput();
  vista.showModal();
  mostrar();
  return {quitar(){ vista.close(); vista.remove(); }};
}
