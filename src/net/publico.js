import { accept, packPose, readPose } from './pose.js';
import { goodName, valid } from './protocol.js';

export function nombre(s) {
  if (!goodName(s)) return 'Viajera';
  const clave=s.normalize('NFD').toLowerCase().replace(/[^a-z]/g,'');
  return /puta|mierda|marica|hijueputa|kut|kanker|lul|hoer|fuck|shit|bitch|nigger/.test(clave)?'Viajera':s;
}
export function zona({x,z},anterior='') {
  const [a,b]=anterior?anterior.split(':').map(Number):[];
  const eje=(v,i)=>Math.abs(v-i*800)<=480?i:Math.round(v/800);
  return `${eje(x,a)}:${eje(z,b)}`;
}
export const destino=(celda,n,llenas)=>n<8?'todos':`${celda}/${Math.min(3,llenas+1)}`;
export function clima(ms,region) {
  const fase=ms/240000+(region==='isla'?0:2), rain=Math.max(0,Math.sin(fase));
  return {hours:(ms/150000)%24,rain,cloud:.2+.8*rain,wind:4+6*rain,windDir:70+20*Math.cos(fase),wet:rain,live:false,fog:0,storm:rain>.9};
}
export function mensaje(p,label) {
  const coche=p.mode==='voertuig' && !['voet','bus'].includes(p.vehicle);
  return JSON.stringify(['p',packPose(p),Math.round(p.speed*10)/10,coche?p.vehicle:'voet',coche?'voertuig':'voet',label]);
}
export function recibir(link,raw,t) {
  if(typeof raw!=='string' || raw.length>256) return false;
  let a;
  try { a=JSON.parse(raw); } catch { return false; }
  if(!Array.isArray(a) || a.length!==6 || a[0]!=='p' || !valid([...a,1])) return false;
  const [,pose,speed,vehicle,mode,name]=a;
  if(mode!==(vehicle==='voet'?'voet':'voertuig') || link.q.length && link.q[0].name!==nombre(name)) return false;
  return accept(link.q,{...readPose(pose),speed,vehicle,mode,name:nombre(name),t});
}
