// Parámetros jugables. Una sola decisión por encuentro, no una lotería por fotograma.
export function negociar(c,p,mano,cruces,dt) {
  const x=p.x-c.x,z=p.z-c.z,d=x*c.dx+z*c.dz;
  if(d<=0 || d>25 || Math.abs(x*c.dz-z*c.dx)>c.edge.road.width+1) {
    c.encuentro=null; return Infinity;
  }
  const e=c.edge, borde=Math.abs((p.z-e.a.z)*e.dx-(p.x-e.a.x)*e.dz)-e.road.width/2;
  if(borde>1.1) { c.encuentro=null; return Infinity; }
  if(!c.encuentro) {
    const marcada=cruces?.some(q=>q.marked && (q.x-p.x)**2+(q.z-p.z)**2<36);
    const umbral=.06+c.driver.gap*.12+(marcada?.18:0)+(c.type<6?-.09:c.type===9?.08:0)
      +Math.min(.09,(d-12)*.01)-Math.max(0,c.speed-6)*.024;
    c.encuentro={umbral,tiempo:0,cede:false};
  }
  const a=c.encuentro;
  if(c.speed<.2) a.tiempo+=dt;
  if(a.tiempo>2.5) return Infinity;
  const paso=borde<0?.24:0, marcha=Math.abs(p.speed)>.65?.12:0;
  if(d>c.speed*c.speed/14+c.end && c.driver.phase/6.28<a.umbral+paso+marcha+(mano?.35:0)) a.cede=true;
  if(!a.cede) return Infinity;
  if(d<7) c.cortesia=.25;
  return Math.sqrt(7*Math.max(0,d-c.end-c.r-1.45));
}

// Buscar el eje más cercano una vez al cargar, no al dibujar cada peatón.
export function orientar(roads,puntos=[]) {
  return puntos.map(q=>{
    let mejor=36, tramo;
    for(const road of roads) {
      if(!['trunk','tertiary','residential','unclassified','service'].includes(road.kind)) continue;
      for(let i=1;i<road.line.length;i++) {
        const [x,z]=road.line[i-1],[u,v]=road.line[i];
        const l=Math.hypot(u-x,v-z)||1,dx=(u-x)/l,dz=(v-z)/l;
        const s=Math.max(0,Math.min(l,(q.x-x)*dx+(q.z-z)*dz));
        const d=(q.x-x-s*dx)**2+(q.z-z-s*dz)**2;
        if(d<mejor) { mejor=d; tramo={...q,dx,dz,road}; }
      }
    }
    return tramo;
  }).filter(Boolean);
}
// Cruzar por mitades: comprobar solo los vehículos cuya trayectoria corta esta mitad.
export function cruzar(a,cars,dt,player) {
  const h=a.home,w=Math.abs(h.w),sign=Math.sign(h.w);
  const t=a.travesia??={avance:0,espera:0,meta:0};
  const dx=h.dz*sign,dz=-h.dx*sign;
  const ritmo=a.phase>4 || t.espera>6?3.2:1.65;
  a.vx=a.vz=0;
  // Si queda atrapado en el margen de cortesía, conservar el radio
  // físico del peatón pero permitirle salir de ese margen.
  const margen=t.quieto>8?.32:.42;
  const ocupado=(x,z)=>player?.mode==='voertuig' && (x-player.x)**2+(z-player.z)**2<5 ||
    cars.some(o=>Math.abs((x-o.x)*o.dx+(z-o.z)*o.dz)<o.end+o.r+margen+.03 &&
      Math.abs((x-o.x)*o.dz-(z-o.z)*o.dx)<o.r+margen);
  // Si el camino queda ocupado, buscar el extremo libre sin saltar el vehículo.
  function bordear() {
    t.quieto=(t.quieto||0)+dt;
    if(t.quieto<1) return;
    const s=t.sentido??=a.phase>3?1:-1;
    const x=a.x+h.dx*s*dt*1.65,z=a.z+h.dz*s*dt*1.65;
    if(ocupado(x,z)) { t.sentido=-s; return; }
    a.dx=h.dx*s; a.dz=h.dz*s; a.vx=a.dx*1.65; a.vz=a.dz*1.65;
    a.x=x; a.z=z;
  }
  // Encerrado antes de la mitad: volver por el camino libre sin atravesar
  // al carro que se ha detenido para dejar pasar.
  if(t.retrocede || t.quieto>9 && t.avance>0 && t.avance<w) {
    t.retrocede=true;
    const paso=Math.min(t.avance,dt*1.65),x=a.x-paso*dx,z=a.z-paso*dz;
    if(ocupado(x,z)) return bordear();
    a.dx=-dx; a.dz=-dz; a.vx=-dx*1.65; a.vz=-dz*1.65;
    a.x=x; a.z=z; t.avance-=paso;
    if(!t.avance) { a.travesia=null; a.wave=false; }
    return;
  }
  if(t.avance===t.meta) {
    t.espera+=dt; a.wave=t.espera>3;
    a.dx=h.dx; a.dz=h.dz;
    const peligro=o=>{
      const x=o.x-a.x,z=o.z-a.z;
      if(x*x+z*z>45**2) return false;
      const lado=x*dx+z*dz, d=-x*o.dx-z*o.dz;
      return lado>-.5 && lado<w+.5 && d> -o.end-o.r && d<o.end+o.r+.7+Math.max(0,o.speed)*(w/ritmo+.45);
    };
    if(cars.some(peligro)) {
      // No huir longitudinalmente ante un carro que intenta ceder. Al parar,
      // el conductor puede terminar de frenar y dejar libre la segunda mitad.
      const sigue=o=>peligro(o) && o.speed>.4 && Math.abs(o.dx*dx+o.dz*dz)<.2 &&
        Math.abs((o.x-a.x)*dx+(o.z-a.z)*dz)<o.r+.45;
      if(t.espera>8 && t.avance && !cars.some(sigue)) bordear();
      if(t.espera>18 && !t.avance) { a.travesia=null; a.wave=false; }
      return;
    }
    t.meta+=w; a.wave=false; t.ritmo=ritmo;
  }
  const paso=Math.min(t.meta-t.avance,dt*t.ritmo),x=a.x+paso*dx,z=a.z+paso*dz;
  if(ocupado(x,z)) return bordear();
  t.quieto=0;
  a.dx=dx; a.dz=dz; a.vx=dx*t.ritmo; a.vz=dz*t.ritmo;
  t.avance+=paso; a.x=x; a.z=z;
  if(t.avance===2*w) {
    const desvio=(a.x-h.x)*h.dx+(a.z-h.z)*h.dz;
    a.x=h.x+dx*2*w+h.dx*desvio; a.z=h.z+dz*2*w+h.dz*desvio;
    a.home={...h,x:a.x,z:a.z,w:-h.w}; a.travesia=null;
  }
}