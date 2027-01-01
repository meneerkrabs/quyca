import { clima } from '../net/publico.js';
// Jaarhoek, tijdvereffening en declinatie volgens de benadering van NOAA.
const rad = Math.PI / 180;
export function solar(day, hour) {
  const a = 2 * Math.PI * (day - 1 + (hour - 12) / 24) / 365;
  const c = Math.cos, s = Math.sin, lat = 12.54 * rad;
  const minutes = 229.18 * (0.000075 + 0.001868*c(a) - 0.032077*s(a) - 0.014615*c(2*a) - 0.040849*s(2*a));
  const d = 0.006918 - 0.399912*c(a) + 0.070257*s(a) - 0.006758*c(2*a) + 0.000907*s(2*a) - 0.002697*c(3*a) + 0.00148*s(3*a);
  const h = ((hour - 12) * 15 + minutes / 4 - 81.715 + 75) * rad;
  return { x: -c(d)*s(h), y: s(lat)*s(d) + c(lat)*c(d)*c(h), z: s(lat)*c(d)*c(h) - c(lat)*s(d) };
}

export function observation(data, now) {
  if (!data) return null;
  const { time, weather_code: code, cloud_cover: cover, precipitation: mm, wind_speed_10m: wind, wind_direction_10m: windDir } = data;
  if (![time, code, cover, mm, wind, windDir].every(Number.isFinite) || now - time > 2700 || time - now > 300 ||
      cover < 0 || cover > 100 || wind < 0 || wind > 100 || windDir < 0 || windDir > 360 || mm < 0) return null;
  return { cloud: cover / 100, rain: Math.min(1, mm / 3), fog: +(code === 45 || code === 48), storm: code >= 95, wind, windDir };
}

const presets = {
  clear: [0.14, 0, 0, 4], cloudy: [0.78, 0, 0, 7], fog: [0.65, 1, 0, 2], storm: [1, 0, 1, 13],
};
const cycle = ['clear', 'clear', 'cloudy', 'storm', 'cloudy', 'clear', 'fog', 'clear', 'cloudy'];
const url = 'https://api.open-meteo.com/v1/forecast?latitude=12.54&longitude=-81.715&wind_speed_unit=ms&timeformat=unixtime&current=weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m';

export function climate(ctx) {
  const {clock,weather,net,test,bus}=ctx;
  let mode = 'fast', source = test ? 'cycle' : 'live', next = 0, data, seconds = 0, sync = 0, following = false;
  // Al despertar no volver a la hora civil, tampoco al heredar la sesión.
  bus?.on('interiors:morning', () => {
    if (mode === 'real') { mode = 'fast'; if (net.host) clock.rate = 24; }
  });
  weather.fog = 0;
  function local(now) {
    const date = new Date(now - 5 * 3600000);
    clock.day = 1 + Math.floor((+date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000);
    clock.hours = (+date % 86400000) / 3600000;
    sync = now + 60000;
  }
  function setTime(value, hours) {
    if (net.publico || !net.host || !['real', 'fast', 'fixed'].includes(value)) return;
    mode = value;
    clock.rate = mode === 'real' ? 1 : mode === 'fast' ? 24 : 0;
    if (mode === 'real') local(Date.now());
    else if (Number.isFinite(hours)) clock.hours = ((hours % 24) + 24) % 24;
  }
  function setWeather(value) {
    if (Object.hasOwn(presets, value) || value === 'cycle' || value === 'live') source = value;
  }
  async function fetchCurrent() {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (res.ok) data = (await res.json()).current;
    } catch { /* Bij uitval verloopt de laatste meting vanzelf. */ }
  }
  function update(dt) {
    seconds += dt;
    if(net.publico) {
      const {hours,...tiempo}=clima(Date.now(),net.publico);
      Object.assign(weather,tiempo);
      mode='fast'; following=false;
      if(!ctx.paused) {
        clock.rate=24;
        if(!ctx.enMision?.()) clock.hours=hours;
      }
      return;
    }
    if (!net.host) { clock.rate = 0; following = true; return; }
    if (following) { following = false; setTime(mode); }
    const now = Date.now();
    if (mode === 'real' && now >= sync) local(now);
    const live = !test && source === 'live';
    if (live && now >= next) { next = now + 900000; fetchCurrent(); }
    const current = live && observation(data, now / 1000);
    weather.live = !!current;
    const key = Object.hasOwn(presets, source) ? source : cycle[Math.floor(seconds / 100) % cycle.length];
    const [cloud, fog, rain, wind] = presets[key];
    const target = current || { cloud, fog, rain, wind, windDir: 70 + 20 * Math.sin(seconds / 73), storm: key === 'storm' };
    weather.storm = target.storm;
    for (const k of ['cloud', 'fog', 'rain', 'wind', 'windDir']) weather[k] += (target[k] - weather[k]) * (1 - Math.exp(-dt / 5));
    weather.wet = Math.max(weather.rain, weather.wet - dt / 90);
  }
  return { setWeather, setTime, update };
}
