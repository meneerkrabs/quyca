import data from '../interiors/san-andres/tiendas.json' with {type:'json'};

// La abertura estimada mira hacia la vía. Fuera de ese cono se oye a través del muro.
export function mix(h,p,{day,hours}) {
  const night=hours>=18 || hours<6;
  const party=(day-1)%7>=5 || data.festivos.includes((day-1)%30+1);
  if(h.seed%100>=28+30*night+24*party) return null;
  const x=p.x-h.x,z=p.z-h.z,d=Math.hypot(x,z);
  if(d>=32) return null;
  const open=(x*h.dx+z*h.dz)>.78*d && hours>=6 && hours<23;
  return {seed:h.seed,cut:open?3400:310,gain:(open?1:.42)*(1-d/32)**2,
    pan:(-x*Math.cos(p.yaw)+z*Math.sin(p.yaw))/Math.max(1,d)};
}

// Dos canales compartidos con el contexto del motor. Pulsos propios, sin muestras.
export function radios(ac) {
  const channels=Array.from({length:2},()=>{
    const filter=ac.createBiquadFilter(),pan=ac.createStereoPanner(),gain=ac.createGain();
    filter.type='lowpass'; gain.gain.value=0;
    filter.connect(pan).connect(gain).connect(ac.destination);
    return {filter,pan,gain,next:0,index:0};
  });
  return (sources,volume)=>{
    const now=ac.currentTime;
    let playing=0;
    for(const [i,c] of channels.entries()) {
      const h=sources[i];
      if(!h || !volume) {
        if(c.seed!==undefined) {
          c.gain.gain.setValueAtTime(0,now);
          c.seed=undefined;
        }
        continue;
      }
      c.gain.gain.setTargetAtTime(h.gain*volume,now,.04);
      playing++;
      c.pan.pan.setTargetAtTime(h.pan,now,.05);
      c.filter.frequency.setTargetAtTime(h.cut,now,.05);
      if(c.seed!==h.seed) {c.seed=h.seed;c.next=now;c.index=0;}
      if(c.next<now) c.next=now;
      while(c.next<now+.13) {
        const n=c.index++,beat=n%8,root=92+h.seed%31;
        if(beat!==2 && beat!==7) {
          const tone=ac.createOscillator(),env=ac.createGain();
          const bass=beat===0||beat===5;
          tone.type=bass?'sine':'triangle';
          tone.frequency.value=bass?root:root*[2,3,3.75,4.5][(n*3+Math.floor(n/8)+h.seed)%4];
          env.gain.setValueAtTime(bass?.11:.045,c.next);
          env.gain.exponentialRampToValueAtTime(.0001,c.next+.23);
          tone.connect(env).connect(c.filter);
          tone.start(c.next); tone.stop(c.next+.24);
        }
        c.next+=.135+(h.seed%7)*.006;
      }
    }
    return playing;
  };
}
