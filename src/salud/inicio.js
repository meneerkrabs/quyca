import { pay } from '../game/state.js';
import { inicio, activar, tratar, fiebre, intento, probabilidad } from './reglas.js';
import { fuente, zona } from './zonas.js';
import { ambiente } from './ambiente.js';

// Puerta de la capa de lugares v1, © colaboradores de OpenStreetMap, ODbL 1.0.
const puesto={id:'w865414483',x:579369.86,z:867739.59,nombre:'Puesto de salud · Quibdó'};
function vegetacion(world,p) {
  for(const b of world.blocks.values()) {
    const datos=b.datos;
    for(const i of datos?.visibles ?? []) {
      const a=datos.trees[i];
      if(a && Math.hypot(a.x-p.x,a.z-p.z)<18) return true;
    }
  }
  for(const a of world.areas) if(a.kind.includes('water') && !/river|stream/.test(a.kind)) {
    let [x,z]=a.ring.at(-1);
    for(const [u,v] of a.ring) {
      const dx=u-x,dz=v-z;
      const f=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
      if(Math.hypot(p.x-x-f*dx,p.z-z-f*dz)<24) return true;
      x=u; z=v;
    }
  }
  return false;
}
export function salud(ctx,estado,guardar) {
  const {t,world,player:p}=ctx;
  const vista=ambiente(ctx);
  const base=inicio(ctx.test?73:crypto.getRandomValues(new Uint32Array(1))[0]);
  const datos=()=>estado.salud ?? base;
  const fecha=()=>Math.floor((Date.now()-18000000)/86400000);
  const consejo=t('Koorts na een reis door malariagebied? Zoek dezelfde dag medische hulp.',
    '¿Fiebre tras viajar a una zona de malaria? Busca atención médica el mismo día.');
  const error=t('Onvoldoende geld of opslaan mislukt','Saldo insuficiente o no se pudo guardar');
  let fraccion=0, aviso=0, carrera=0, cerrado=false;
  function cambiar(fn,precio=0) {
    const anterior=estado.salud, saldo=estado.cash, n=estado.ledger.length;
    if(precio && !pay(estado,'salud:'+crypto.randomUUID(),-precio)) return false;
    estado.salud={...datos()};
    fn(estado.salud);
    if(guardar()) return true;
    if(anterior) estado.salud=anterior;
    else delete estado.salud;
    estado.cash=saldo; estado.ledger.length=n;
    return false;
  }
  function opciones(crear,boton,cerrar) {
    const mensaje=crear('p',consejo);
    const nombre=()=>datos().activo?t('Muggen uitschakelen','Desactivar zancudos'):t('Muggen inschakelen','Activar zancudos');
    const b=boton(nombre(),()=>{
      if(!cambiar(a=>activar(a,!a.activo))) mensaje.textContent=error;
      else { aviso=fraccion=0; b.textContent=nombre(); actualizar(0); }
    });
    const volumen=crear('input','',crear('label',t('Gezoem','Zumbido')));
    volumen.ariaLabel=t('Volume gezoem','Volumen del zumbido');
    volumen.type='range'; volumen.value=datos().volumen;
    volumen.onchange=()=>{
      if(!cambiar(a=>{a.volumen=volumen.valueAsNumber;})) {
        mensaje.textContent=error; volumen.value=datos().volumen;
      }
    };
    boton(t('Gezondheidspost markeren','Marcar puesto de salud')+' · Quibdó',()=>{cerrar();ctx.marcarEstacion(puesto);});
    crear('p',t('Fictieve post. Koop bescherming binnen. De klamboe werkt als je stilstaat.',
      'Puesto ficticio. Compra protección dentro. El toldillo funciona al quedarte quieto.'));
    crear('p',fuente+' · '+t('Benadering per departement','Aproximación por departamento'));
  }
  function visitar(l,boton,texto) {
    if(l.id!==puesto.id && l.formato!=='hospital') return;
    const rotulo=t('Fictieve gezondheidspost','Puesto de salud ficticio');
    texto.style.cssText='max-width:44em;margin:4px auto 8px;line-height:1.4';
    const cabecera=document.createElement('strong');
    cabecera.textContent='✚ '+rotulo;
    cabecera.style.cssText='display:block;color:#93ebcf;font-size:16px';
    texto.replaceChildren(cabecera,consejo);
    const prueba=boton(t('Gratis test','Prueba gratis'),()=>{
      const positivo=!!datos().dia;
      texto.textContent=rotulo+' · '+(positivo?t('Positief','Positiva'):t('Negatief','Negativa'))+' · '+consejo;
      cura.hidden=!positivo;
    });
    const cura=boton(t('Gratis behandeling','Tratamiento gratis'),()=>{
      if(!cambiar(tratar)) { texto.textContent=error; return; }
      cura.hidden=true;
      texto.textContent=rotulo+' · '+t('Hersteld','Te recuperaste');
      prueba.focus();
    });
    cura.hidden=true;
    prueba.style.background=cura.style.background='#266782';
    for(const [k,n,precio] of [['repelente',t('Muggenspray','Repelente'),3000],
      ['toldillo',t('Klamboe','Toldillo'),8500],['ropa',t('Lange kleding','Ropa larga'),12000]]) {
      const b=boton(n+' $'+precio,()=>{
        if(datos()[k] || !cambiar(a=>{a[k]=true;},precio)) { texto.textContent=error; return; }
        texto.textContent=rotulo+' · $'+estado.cash;
        comprado();
      });
      function comprado() { b.disabled=true; b.textContent='✓ '+n; }
      if(datos()[k]) comprado();
    }
  }
  function actualizar(dt) {
    if(cerrado) return;
    const a=datos(), hora=ctx.clock.hours;
    const febril=fiebre(a,estado.day,fecha());
    const libre=!ctx.paused && !document.hidden && !p.busy && p.mode==='voet';
    carrera=febril && libre ? Math.max(0,Math.min(6,carrera+(Math.abs(p.speed)>2?dt:-dt*.5))) : 0;
    if (!febril || !libre || carrera<=1) ctx.fatiga=false;
    else if (carrera>=4) ctx.fatiga=true;
    const h=libre && a.activo && (hora>=18 || hora<5)?world.height(p.x,p.z):NaN;
    const noche=h>=0 && h<1700;
    aviso=Math.max(0,aviso-dt);
    const cubierto=noche && a.toldillo && Math.abs(p.speed)<.1;
    if(noche && (fraccion+=dt)>=1) {
      fraccion-=1;
      if(!estado.salud) estado.salud={...a};
      if(++estado.salud.segundos>=30) {
        estado.salud.segundos=0;
        const riesgo=zona(p.x/110585.9-81.9,13.5-p.z/111195.1,h);
        const prob=probabilidad({...a,toldillo:cubierto},hora,vegetacion(world,p));
        let pica;
        if(cambiar(s=>{pica=intento(s,prob,riesgo,estado.day,fecha());}) && pica) aviso=3;
      }
    }
    vista.mostrar(dt,a,noche,febril,aviso,cubierto);
  }
  function quitar() { if(!cerrado) { cerrado=true; ctx.fatiga=false; vista.quitar(); } }
  return {actualizar,opciones,visitar,quitar};
}
