import { dorm, validStay } from './stay.js';

export const duration = 34;
export const effects = ['', 'strips', 'move', 'alarm'];
export const bunks = [[-2.46,'A','#168688'],[-.82,'C','#c86a45'],[.82,'D','#b54963'],[2.46,'B','#9b6cb1']];
const door = [0,1.3,-.24];
const bed = code => [bunks.find(([,letter])=>letter===code[0])[0],code[1]==='1'?.8:2,-4];
// Reloj de la representación, independiente de la hora del mundo.
export function score(seed,effect) {
  // Mezcla determinista de la semilla para elegir quién no llega esta vez.
  const bits = (Math.imul(Math.imul(seed,2654435761),1664525)+0x3c6ef35f) >>> 0;
  const options = ['bags','slam','party','bunk','talk','keys','alarm'];
  // Siempre queda una pista verificable. Seis o siete voces, incluso con tiras.
  const keep = effect==='alarm'?'alarm':effect==='move'?'bunk':'';
  const optional = options.filter(k=>k!=='bags' && k!==keep);
  const omit = optional[Math.floor(bits/4294967296*optional.length)];
  const events = [];
  function cue(at,hour,kind,source) {
    if(kind!==omit) events.push({id:seed+':'+at,at,hour,kind,source});
  }
  if(effect!=='strips') cue(0,'23:45','snore',bed('A1'));
  cue(4,'00:30','party',door);
  cue(8,'01:20','slam',door);
  cue(12,'02:10','bags',bed(seed%2?'D2':'B2'));
  cue(16,'02:40','talk',bed('A2'));
  cue(20,'03:40','keys',door);
  cue(24,'04:20','bunk',bed(effect==='move'?'D1':'C2'));
  for(let n=0;n<3;n++) cue(28+2*n,['05:00','05:05','05:10'][n],'alarm',bed('B1'));
  return events;
}

export function nextSeed(seed,previous) {
  if(!Number.isInteger(previous?.seed)) return seed;
  const mix=n=>score(n,'').map(e=>e.kind).join();
  // Cambiar el bit alto desplaza el sorteo medio ciclo (multiplicadores impares).
  return mix(seed)===mix(previous.seed)?(seed^0x80000000)>>>0:seed;
}

export function recovery(r) {
  return 18 + (r.plugs?22:0) + (r.pillow?6:0) + (r.quiet?5:0) + (r.move?4:0) +
    (r.desk?6:0) + (r.swap?5:0) + (r.terrace?8:0) + (r.effect==='strips'?6:0) - (r.noisy?6:0);
}
// La madrugada pertenece a la misma noche hasta la entrega de llaves.
const nightOf = c => c.day-Number(c.hours<11);
export const hasBreakfast = (d,stay,c) => d && (!d.choice || d.key===stay?.id || d.night>=nightOf(c));
export function settle(s,clock,r) {
  if(!validStay(s.stay,dorm,clock) || s.stay.id!==r.key || hasBreakfast(s.dorm,s.stay,clock)) return false;
  // Recuperar una fracción de lo que falta distingue la posada incluso con energía alta.
  s.energy += (100-s.energy)*recovery(r)/100;
  s.returnTo = dorm.id;
  s.dorm = {key:r.key,seed:r.seed,night:nightOf(clock),clue:!!r.clue,
    noisy:!!r.noisy,choice:'',next:r.guest?s.dorm?.next || '':''};
  return true;
}
const consequences = {talk:'strips',joke:'move',quiet:'',gossip:'alarm',sorry:''};
export function decide(s,key,choice) {
  const d = s.dorm;
  if(!d || d.key!==key || !Object.hasOwn(consequences,choice)) return false;
  if(choice==='sorry' ? !['gossip','joke'].includes(d.choice) : !!d.choice) return false;
  s.dorm = {...d,choice,next:choice==='quiet'?d.next:consequences[choice]};
  return true;
}