import perfil from './perfil.json' with { type: 'json' };
import { salida, margen, comparar } from './sol.mjs';

const $ = selector => document.querySelector(selector);
const [foto, modelo] = document.querySelectorAll('canvas');
const mes = $('select'), mensaje = $('[role=status]');
const meses = Array.from({length:12}, (_,i) => salida(i+1, perfil.elevaciones));
const nombre = s => new Date(s.utc).toLocaleDateString('es-CO',{day:'numeric',month:'long',timeZone:'UTC'});
const grados = s => `${s.azimut.toFixed(1).replace('.',',')}° ± ${margen}°`;
function hora(s) {
  const minuto = Math.round(s.utc/60000)*60000;
  return new Date(minuto).toLocaleTimeString('es-CO',{timeZone:'America/Bogota',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
}
function dibujar(canvas, s) {
  const c = canvas.getContext('2d');
  const x = a => (a-50)*12, y = h => 294-13*h;
  const u = x(s.azimut), v = y(s.borde);
  const cielo = c.createLinearGradient(0,0,0,270);
  cielo.addColorStop(0,'#506396'); cielo.addColorStop(.5,'#ee9974'); cielo.addColorStop(1,'#ffde82');
  c.fillStyle=cielo; c.fillRect(0,0,960,320);
  c.fillStyle='#fffbcc70'; c.fillRect(x(s.azimut-margen),0,24*margen,320);
  c.fillStyle='#fff9bc'; c.shadowColor='#ffee93'; c.shadowBlur=42;
  c.beginPath(); c.arc(u,v,19,0,Math.PI*2); c.fill(); c.shadowBlur=0;
  c.fillStyle='#233249'; c.beginPath(); c.moveTo(0,320);
  perfil.elevaciones.forEach((h,i) => c.lineTo(x(50+i/10),y(h)));
  c.lineTo(960,320); c.fill();
  c.fillStyle='#fff4d8'; c.font='bold 30px system-ui'; c.textAlign='center';
  for (let a=60;a<=120;a+=15) {
    c.fillRect(x(a)-1,243,2,14);
    c.fillText(a===90?'90° E':a+'°',x(a),297);
  }
}

const casos = [{etiqueta:6, imagen:12},{etiqueta:3, imagen:9}];
let indice = 0;
for (const [i,s] of meses.entries()) mes.add(new Option(nombre(s),String(i+1)));
function actualizar() {
  const {etiqueta,imagen} = casos[indice];
  const referencia = meses[imagen-1], sol = meses[Number(mes.value)-1];
  $('#etiqueta').textContent = `Foto ficticia · Etiqueta: ${nombre(meses[etiqueta-1])}`;
  $('#foto').textContent = `Dirección en la foto: ${grados(referencia)}`;
  $('#calculo').textContent = `${nombre(sol)} · ${hora(sol)} · ${grados(sol)}`;
  dibujar(foto,referencia); dibujar(modelo,sol);
  mensaje.textContent = '¿Se superponen las dos bandas en la fecha indicada?';
}
function responder(descartar) {
  const {etiqueta,imagen} = casos[indice];
  if (Number(mes.value)!==etiqueta) {
    mensaje.textContent = 'Selecciona primero la fecha de la etiqueta para contrastarla.';
    return;
  }
  const posible = comparar(meses[etiqueta-1].azimut,meses[imagen-1].azimut);
  if (posible) mensaje.textContent = descartar ? 'Las bandas se superponen. Prueba también septiembre.' :
    'Ambigua. Marzo y septiembre son compatibles. No se puede confirmar la fecha.';
  else mensaje.textContent = descartar ? 'Fecha descartada. En junio el Sol sale al norte del este y en la foto, al sur. Prueba diciembre.' :
    'Revisa los intervalos: ¿comparten alguna dirección?';
}
$('#fuente').textContent = `${perfil.fuente}. ${perfil.aviso}. ${perfil.exencion}`;
$('#falsa').onclick = () => responder(true);
$('#posible').onclick = () => responder(false);
$('#otra').onclick = () => { indice = 1-indice; mes.value='1'; actualizar(); };
mes.onchange = actualizar;
actualizar();
