// Reloj en ms de época, inyectado por el adaptador. Sin almacenamiento ni E/S.
const tipos = ['voet','golfkar','scooter','motor','auto','taxi','bus','suv','pickup','golfkar-lang'];
export function nombre(s) {
  const limpio = Array.from(s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()).slice(0,20).join('');
  const clave = limpio.normalize('NFD').toLowerCase().replace(/[^a-z]/g,'');
  return /[<>]/.test(s) || !clave || /puta|mierda|marica|hijueputa|kut|kanker|lul|hoer|fuck|shit|bitch|nigger/.test(clave) ? 'Viajera' : limpio;
}
const celda = x => Math.floor(x/340);
export class Mundo {
  jugadores = new Set();
  alta(t) {
    if (this.jugadores.size >= 250) return null;
    const p = {id:crypto.randomUUID().slice(0,18), ultimo:t, visibles:new Set(), margen:5};
    this.jugadores.add(p);
    return p;
  }
  recibe(p,v,t) {
    if (!Array.isArray(v)) return false;
    if (!p.zona) {
      if (v.length!==3 || v[0]!=='hola' || !['isla','continente'].includes(v[1]) || typeof v[2]!=='string') return false;
      p.zona=v[1]; p.nombre=nombre(v[2]);
    } else {
      const [,x,y,z,g,s,tipo]=v;
      const limite=p.zona==='isla'?15000:2000000;
      if (v.length!==7 || v[0]!=='p' || ![x,y,z,g,s].every(Number.isFinite) || !tipos.includes(tipo) ||
          Math.abs(x)>limite || Math.abs(z)>limite || Math.abs(y)>(limite===15000?1000:7000) || Math.abs(g)>7 || Math.abs(s)>80) return false;
      if (p.fila) {
        // La tolerancia no se acumula por mensaje.
        const resto=p.margen+Math.min(400,Math.max(0,t-p.ultimo)*.08)-Math.hypot(x-p.x,y-p.y,z-p.z);
        if (resto<0) return false;
        p.margen=Math.min(5,resto);
      }
      Object.assign(p,{x,y,z,fila:[p.id,p.nombre,x,y,z,g,s,tipo]});
    }
    p.ultimo=t;
    return true;
  }
  prepara(t) {
    this.t=t;
    this.grid=new Map();
    for (const p of this.jugadores) if (p.fila) {
      const k=`${p.zona}:${celda(p.x)}:${celda(p.z)}`;
      if (!this.grid.has(k)) this.grid.set(k,[]);
      this.grid.get(k).push(p);
    }
  }
  vista(p) {
    const cerca=[], t=this.t;
    for(let i=celda(p.x)-1;i<=celda(p.x)+1;i++) for(let j=celda(p.z)-1;j<=celda(p.z)+1;j++) {
      for(const q of this.grid.get(`${p.zona}:${i}:${j}`)??[]) if (q!==p) {
        const d=Math.hypot(q.x-p.x,q.z-p.z,q.y-p.y), visto=p.visibles.has(q.id);
        if(d<=(visto?340:300)) cerca.push({q,d,visto,peso:d-(visto?8:0)});
      }
    }
    const grupo=cerca.sort((a,b)=>a.peso-b.peso).slice(0,12);
    p.visibles=new Set(grupo.map(a=>a.q.id));
    const lejos=!(t<p.siguiente);
    if(lejos) p.siguiente=t+450;
    return [p.id,this.jugadores.size,(t/150000)%24,Math.max(0,Math.sin(t/240000)),
      grupo.map(({q,d,visto})=>d>100 && visto && !lejos?q.id:q.fila)];
  }
}
