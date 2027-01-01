import { readPose } from './pose.js';
import { validArrival } from './enlace.js';

export function invite(hash) {
  if (/^#wereld=[a-f0-9-]{36}&sleutel=[a-f0-9-]{36}$/.test(hash)) return hash;
  return `#wereld=${crypto.randomUUID()}&sleutel=${crypto.randomUUID()}`;
}

export function leader(id, start, peers, now) {
  for (const [key, p] of peers) {
    if (!p.start || now - p.seen > 4500) continue;
    if (p.start < start || (p.start === start && key < id)) {
      id = key; start = p.start;
    }
  }
  return id;
}

export function allow(meter, now, size = 0) {
  if (!(now < meter.end)) { meter.end = now + 1000; meter.count = meter.bytes = 0; }
  meter.bytes += size;
  return ++meter.count <= 40 && meter.bytes <= 48 * 1024;
}

const range = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const tuple = (a,n) => Array.isArray(a) && a.length === n;
export const goodName = s => typeof s === 'string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,19}$/u.test(s);
const vehicles = ['golfkar','scooter','motor','auto','taxi','voet','bus','suv','pickup','golfkar-lang'];
function bounded(v, depth = 0) {
  if (depth > 6) return false;
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return range(v,-1e15,1e15);
  if (typeof v === 'string') return v.length <= 256 && !/[\p{Cc}\p{Cf}<>]/u.test(v);
  if (Array.isArray(v)) return v.length <= 1024 && v.every(x => bounded(x,depth+1));
  return typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype &&
    Object.keys(v).length <= 64 && Object.entries(v).every(([k,x]) =>
      /^[\w:.-]{1,48}$/.test(k) && !['__proto__','prototype','constructor'].includes(k) && bounded(x,depth+1));
}

// life.snapshot: id, voertuigtype, x/z in cm, vx/vz in cm/s en hoek in honderdsten.
function traffic(rows) {
  if (rows === null) return true;
  if (!Array.isArray(rows) || rows.length > 40) return false;
  const seen = new Set();
  for (const row of rows) {
    if ((!tuple(row,7) && !tuple(row,8) && !tuple(row,22)) || !row.every(Number.isSafeInteger)) return false;
    const [id,type,x,z,vx,vz,yaw] = row;
    if (row.length === 22 && (row[8]!==1 || !range(row[9],0,800) || !range(row[10],0,3000) ||
      // La abscisa es longitud acumulada, no una coordenada del mapa.
      !range(row[11],-100,1e7) || !range(row[12],0,2) || !row.slice(13).every(n=>range(n,-2e6,2e6)) ||
      row[12] && !(row[13]>=0 && row[13]<=row[16] && row[16]<=row[17] && row[17]<row[18] &&
        range(row[14],0,2000) && range(row[15],0,2000) && range(row[19],0,row[18])))) return false;
    if (row.length >= 8 && (!range(row[7],0,831) || (row[7]&6) === 6 || (type >= 6 && row[7]))) return false;
    if (id < 0 || seen.has(id) || !range(type,0,9) || Math.abs(x)>2e6 || Math.abs(z)>2e6 ||
        Math.hypot(vx,vz)>3000 || Math.abs(yaw)>315) return false;
    seen.add(id);
  }
  return true;
}

const before = (day,hours,m) => day < m.day || (day === m.day && hours < m.hours);
export const nightId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
function validClock(x) {
  if (tuple(x,3)) return true;
  if (!tuple(x,4)) return false;
  const [hours,day,,m] = x;
  return !!m && nightId(m.id) && Number.isInteger(m.day) && range(m.day,0,1e7) &&
    m.hours === 7 && Object.keys(m).length === 3 && !before(day,hours,m);
}

// Un testigo devuelve la decisión si el sucesor aún anuncia la noche anterior.
export function syncClock({clock,net,bus},[hours,day,rate,m]) {
  const last = net.morning;
  if (last && before(day,hours,last)) {
    net.send('night',{op:'witness',...last});
    return false;
  }
  Object.assign(clock,{hours,day,rate});
  if (m && (!last || m.day > last.day)) {
    net.morning = m;
    bus?.emit('interiors:morning');
  }
  return true;
}

export function valid(a) {
  if (!Array.isArray(a)) return false;
  const [kind, x, y, z] = a;
  switch (kind) {
    case 'p': return a.length === 7 && !!readPose(x) && range(y,-80,80) && vehicles.includes(z) &&
      ['voet','voertuig','baile','bus','buszit'].includes(a[4]) &&
      (a[4] === 'baile' ? z === 'voet' : true) && (z === 'bus') === (a[4] === 'bus' || a[4] === 'buszit') &&
      goodName(a[5]) && Number.isSafeInteger(a[6]) && a[6] > 0;
    case 'm':
      if (typeof x === 'string' && x.startsWith('tunal:')) return a.length === 3 &&
        (x === 'tunal:clear' ? y === null : (x === 'tunal:offer' || x === 'tunal:show') && validArrival(y));
      return a.length === 3 && typeof x === 'string' && /^[a-z][\w:.-]{0,39}$/i.test(x) &&
      bounded(y) && JSON.stringify(a).length <= 2048;
    case 'w': return a.length === 4 && validClock(x) && range(x[0],0,24) && Number.isInteger(x[1]) &&
      range(x[1],0,1e7) && range(x[2],0,86400) && tuple(y,8) && range(y[0],0,1) && range(y[1],0,1) &&
      range(y[2],0,250) && range(y[3],-360,360) && range(y[4],0,1) && typeof y[5] === 'boolean' &&
      range(y[6],0,1) && typeof y[7] === 'boolean' &&
      traffic(z);
    default: return false;
  }
}