import { opcionesReporte } from './reportes.js';
import { paisaje } from './paisaje.js';

// El diálogo se instala antes de los controles del mundo, también al entrar por enlace.
export function protegerTeclas() {
  for (const tipo of ['keydown','keyup','keypress']) addEventListener(tipo,e => {
    const panel=document.querySelector('dialog.inicio[open]');
    if (!panel) return;
    e.stopImmediatePropagation();
    if (tipo !== 'keydown') return;
    if (e.key === 'Escape') { e.preventDefault(); panel.volver(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); mover(panel,e.key==='ArrowUp'?-1:1);
    }
    if (e.key==='Enter' && e.target.type==='search' && !e.isComposing) {
      e.preventDefault(); panel.querySelector('.resultados button')?.click();
    }
  },true);
}
function mover(panel,paso) {
  const opciones=[...panel.querySelectorAll('button:enabled,input')];
  const i=opciones.indexOf(document.activeElement);
  opciones[(i+paso+opciones.length)%opciones.length]?.focus();
}
export function mando(accion) {
  let anterior;
  function leer() {
    const b=Array.from(navigator.getGamepads?.() ?? []).find(Boolean)?.buttons ?? [];
    const ahora=b.map(x=>x.pressed);
    if (anterior) accion(i=>ahora[i]&&!anterior[i]);
    anterior=ahora;
    requestAnimationFrame(leer);
  }
  leer();
}
let activo;
export function elegir(ctx,{inicio=false,busqueda=false,historiaDirecta=false,continuar,guardar,soloPosicion=false,riesgo,fuentes}={}) {
  if (activo) return;
  const {t}=ctx, key=ctx.test?'quyca.test.game':'quyca.game';
  const pausa=ctx.paused;
  ctx.paused=true;
  ctx.drive?.resetInput();
  const panel=activo=document.createElement('dialog');
  panel.className='inicio';
  document.body.append(panel);
  let volver, anterior, liberar, revision=0;
  panel.oncancel=e=>{e.preventDefault();panel.volver();};
  panel.volver=()=>volver?.();
  function cerrar() {
    panel.close(); panel.remove(); activo=null; ctx.paused=pausa; ctx.drive?.resetInput();
  }
  function control() {
    if (!panel.open) return;
    const b=Array.from(navigator.getGamepads?.() ?? []).find(Boolean)?.buttons ?? [];
    const ahora=b.map(x=>x.pressed);
    const pulso=i=>anterior && ahora[i]&&!anterior[i];
    if (pulso(1)||pulso(9)) volver?.();
    else if (pulso(12)||pulso(13)) mover(panel,pulso(12)?-1:1);
    else if (pulso(0)) document.activeElement?.click();
    anterior=ahora;
    requestAnimationFrame(control);
  }
  function crear(tag,texto='',padre=panel) {
    const el=document.createElement(tag); el.textContent=texto; padre.append(el); return el;
  }
  function boton(texto,fn,padre) {
    const b=crear('button',texto,padre); b.onclick=fn; return b;
  }
  function pagina(titulo,atras) {
    liberar?.(); liberar=null;
    panel.classList.remove('portada');
    revision++;
    panel.replaceChildren(); volver=atras;
    panel.ariaLabel=titulo;
    if (atras) boton(t('Terug','Volver'),atras).className='volver';
    crear('h1',titulo); panel.scrollTop=0;
  }
  function leer(sufijo='') {
    try {return JSON.parse(localStorage.getItem(key+sufijo));} catch {return null;}
  }
  function salir(l,sinGuardar=false) {
    if (!sinGuardar && guardar && !guardar()) {
      const error=panel.querySelector('[role=alert]') ?? crear('p');
      error.role='alert'; error.textContent=t('Opslaan mislukt. Je blijft hier.','No se pudo guardar. Sigues aquí.');
      // En el continente solo se pierde la posición: la historia y el dinero no se tocan.
      if (soloPosicion && !panel.querySelector('.sin-guardar'))
        boton(t('Vertrekken zonder deze plek te bewaren','Salir sin guardar esta posición'),()=>salir(l,true)).className='sin-guardar';
      error.scrollIntoView({block:'nearest'}); return;
    }
    const url=new URL(location.href), q=url.searchParams;
    url.hash='';
    for (const k of ['plek','stand','kijk','lugar','regreso','visita','plaza','grupo','wereld','sleutel','inicio','evento','sitio']) q.delete(k);
    if (!l) q.set('regreso','1');
    else if (l.id==='88001') {
      q.set('visita','1');
      if (l.playa) q.set('plek','12.58635,-81.69721');
    }
    else q.set('lugar',/^\d{5}$/.test(l.id)?`${l.lat},${l.lon}`:l.id);
    if (l?.sitio) q.set('sitio',l.sitio.slice(0,80));
    if (l) try {sessionStorage.setItem(key+'.destino',JSON.stringify([url.href,l.id]));} catch {}
    liberar?.();
    location.assign(url);
  }
  function confirmar(l) {
    if (!l && continuar) { cerrar(); continuar(); return; }
    const aviso=riesgo?.();
    if (!aviso) return salir(l);
    pagina(l?.nombre ?? t('Verhaal','Historia'),l?buscar:historiaDirecta?cerrar:portada);
    crear('p',aviso);
    boton(t('Vertrekken','Salir'),()=>salir(l)).focus();
  }
  function portada() {
    const partida=leer();
    pagina(inicio?'Quyca':t('Menu','Menú'),inicio?null:cerrar);
    if (inicio) {
      crear('small','COLOMBIA');
      panel.classList.add('portada');
    }
    const historia=boton(partida||!inicio?t('Verdergaan met het verhaal','Continuar la historia'):t('Verhaal','Historia'),()=>confirmar());
    // Los valores 0 a 4 son pasos del primer capítulo, no capítulos distintos.
    if (partida) {
      const detalle = partida.vuelo==='asiento' ? t('Vlucht naar Bogotá','Vuelo a Bogotá')
        : partida.story===4 ? 'ADZ → BOG' : t('De bagageband','La cinta de equipaje');
      crear('span',t('Hoofdstuk 01 · ','Capítulo 01 · ')+detalle,historia);
    }
    boton(t('Naar een locatie','Ir a un lugar'),buscar);
    if (ctx.tanqueo) boton(ctx.tanqueo.nombre,()=>{cerrar(); ctx.tanqueo.ruta();});
    if (ctx.salud) {
      const titulo=t('Opties · Muggen','Opciones · Zancudos');
      boton(titulo,()=>{ pagina(titulo,portada); ctx.salud.opciones(crear,boton,cerrar); });
    }
    boton(t('Probleem melden','Reportar un problema'), reportar);
    historia.focus();
    if (inicio) liberar=paisaje(panel,t,confirmar);
  }
  function reportar() {
    pagina(t('Probleem melden','Reportar un problema'), portada);
    opcionesReporte(t, (mensaje) => crear('p', mensaje), boton);
    panel.querySelector('.volver').focus();
  }
  async function buscar() {
    pagina(t('Naar een locatie','Ir a un lugar'),busqueda?cerrar:portada);
    const token=revision;
    const input=crear('input'); input.type='search'; input.maxLength=90;
    input.ariaLabel=input.placeholder=t('Plaats of coördinaten','Lugar o coordenadas');
    input.focus();
    const estado=crear('div',t('Laden…','Cargando…')); estado.role='status';
    const lista=crear('div'); lista.className='resultados';
    try {
      const {cargar}=await import('./fuentes.js');
      const fuente=await cargar(fuentes);
      if (token!==revision || !panel.open) return;
      const sorpresa=boton(t('Verras me','Sorpréndeme'),()=>mostrar([fuente.azar()]));
      sorpresa.className='azar';
      const mapa=crear('canvas'); mapa.ariaLabel=t('Kaart van Colombia','Mapa de Colombia');
      fuente.mapa(mapa,l=>{input.value=l.nombre;mostrar([l]);});
      function mostrar(filas,recientes=false) {
        lista.replaceChildren();
        estado.textContent=recientes ? (filas.length?t('Recent','Recientes'):'') : filas.length ? t('Resultaten','Resultados') : t('Geen resultaat. Probeer een andere naam.','Sin resultados. Prueba otro nombre.');
        for (const l of filas.slice(0,12)) {
          const destino=fuente.destino(l);
          if (!fuente.enMapa(l)) estado.textContent=t('Buiten de kaart. Dichtstbijzijnde plek:','Sin cobertura. Lugar más cercano:');
          const b=boton(destino.nombre,()=>confirmar(destino),lista);
          if (destino.departamento) crear('span',destino.id==='88001'?'Archipiélago de San Andrés':destino.departamento,b);
        }
      }
      let turno=0;
      input.oninput=async()=>{
        const n=++turno, q=input.value.trim();
        if (!q) return mostrar(fuente.recientes(leer('.recientes')),true);
        if (/^gasolin(?:a|era)$/i.test(q)) {
          const {buscarEstaciones}=await import('../combustible/red.js');
          if (turno!==n || token!==revision || !panel.open) return;
          const p=ctx.origen ? ctx.player : {x:20460+(ctx.player?.x||0),z:106747+(ctx.player?.z||0)};
          return mostrar(buscarEstaciones(q,p));
        }
        const filas=fuente.buscar(q);
        mostrar(filas.slice(0,8));
        if (!fuente.haySitios(q)) return;
        if (!filas.length) estado.textContent=t('Zoeken…','Buscando…');
        await new Promise(r=>setTimeout(r,350));
        if (turno!==n || !panel.open) return;
        try {
          const sitios=await fuente.sitios(q);
          if (turno!==n || token!==revision || !panel.open) return;
          if (sitios.length || !filas.length) {
            // No quitar el foco a quien ya recorre la lista con teclado o control.
            const i=[...lista.children].indexOf(document.activeElement);
            mostrar([...filas.slice(0,sitios.length?4:8),...sitios]);
            if (i>=0) lista.children[Math.min(i,lista.children.length-1)]?.focus();
          }
        } catch {
          if (turno===n && token===revision) estado.textContent=filas.length
            ? t('Alleen plaatsen. Winkels en musea laden niet.','Solo municipios. No cargaron tiendas ni museos.')
            : t('Zoeken mislukt. Probeer opnieuw.','No se pudo buscar. Intenta de nuevo.');
        }
      };
      input.oninput();
    } catch {
      estado.textContent=t('Laden mislukt','Error al cargar');
      boton(t('Opnieuw proberen','Reintentar'),buscar);
    }
  }
  panel.showModal();
  if (busqueda) buscar();
  else if (historiaDirecta) {
    pagina(t('Verhaal','Historia'),cerrar);
    confirmar();
  } else portada();
  control();
}
export function recordar(key) {
  try {
    const [url,id]=JSON.parse(sessionStorage.getItem(key+'.destino') || '[]');
    if (url!==location.href) return;
    sessionStorage.removeItem(key+'.destino');
    const anteriores=JSON.parse(localStorage.getItem(key+'.recientes')||'[]');
    localStorage.setItem(key+'.recientes',JSON.stringify([...new Set([id,...anteriores])].slice(0,4)));
  } catch { /* El historial es opcional. */ }
}