// Modelo de juego en el plano del cartel. La fase empieza al lanzar.
const limitar=(x,a,b)=>Math.max(a,Math.min(x,b));
export function brisa({wind,windDir},s){
  const rafaga=Math.sin(s*1.7)*.22+Math.sin(s*.61)*.16;
  const fuerza=wind*(1+rafaga);
  return {fuerza,lado:-Math.sin(windDir*Math.PI/180),rafaga:wind>0&&rafaga>.16};
}
export function crear(larga,tope){return {larga,tope,hilo:8,giro:0,x:0,altura:0};}
export function mover(c,v,giro,soltar,dt){
  c.hilo=limitar(c.hilo+soltar*7*dt,4,c.tope);
  c.giro=limitar(c.giro+giro*dt*(c.larga ? .83 : 1.2),-1,1);
  const empuje=limitar(v.fuerza/6,0,1);
  const altura=c.hilo/24*Math.sqrt(empuje)*(1-.18*Math.abs(c.giro));
  c.altura+=(altura-c.altura)*(1-Math.exp(-dt*2));
  const deriva=v.lado*empuje*(c.larga ? .12 : .23);
  c.x+=((c.giro*.75+deriva)*Math.sqrt(c.altura)-c.x)*(1-Math.exp(-dt*3));
}

// El mismo orden y la misma proyección en todas las pantallas.
export function trazar(yo,c,otros){
  const ids=[yo,...otros.keys()].sort();
  return ids.map((id,i)=>{
    const propia=id===yo, vela=propia?c:otros.get(id);
    const pie=ids.length===1 ? .5 : .38+.24*i/(ids.length-1);
    return {propia,pie,x:pie+vela.x*.31,y:.15+.8*vela.altura,larga:vela.larga};
  });
}
export function cruce(a,b){
  const y=Math.min(a.y,b.y);
  return (a.pie-b.pie)*(a.pie-b.pie+y*((a.x-a.pie)/a.y-(b.x-b.pie)/b.y))<0;
}

// Cada piloto publica solo su propia vela. No hay dueño común que migrar.
let secuencia=0;
// El último número sobrevive al taller, pero no a la conexión. Incluso a pie
// registramos las retiradas sin guardar la pose ni dibujar nada.
const ultimos=new WeakMap(), receptores=new WeakMap();
function aceptar(net,{type,from,data}){
  if(type!=='villa:cometa'||from===net.id)return;
  const enlace=net.enlace?.(from),{n,c}=data??{};
  if(!enlace||!Number.isSafeInteger(n)||n<=(ultimos.get(enlace)??0))return;
  if(c!==null && (!Number.isFinite(c?.x)||Math.abs(c.x)>1||!Number.isFinite(c.altura)||
    c.altura<0||c.altura>1||typeof c.larga!=='boolean'))return;
  ultimos.set(enlace,n);
  return enlace;
}
export function plaza({net,peers,bus}){
  const otros=new Map(), vistos=new Map();
  let proximo=0;
  function publicar(c){net.send('villa:cometa',{n:++secuencia,c:c&&{x:c.x,altura:c.altura,larga:c.larga}});}
  function recibir(m,ahora=performance.now()){
    const enlace=aceptar(net,m);
    if(!enlace||!peers.has(m.from))return;
    const {from,data:{c}}=m;
    vistos.set(from,{enlace,ahora});
    if(c)otros.set(from,c);else otros.delete(from);
  }
  if(bus){
    if(!receptores.has(bus))bus.on('net:msg',m=>{
      const activo=receptores.get(bus);
      if(activo)activo(m);else aceptar(net,m);
    });
    receptores.set(bus,recibir);
  }
  function tick(ahora,c){
    for(const [id,v] of vistos){
      if(!peers.has(id)||net.enlace(id)!==v.enlace||ahora-v.ahora>2000){
        otros.delete(id);vistos.delete(id);
      }
    }
    if(ahora>=proximo){publicar(c);proximo=ahora+120;}
  }
  return {otros,recibir,tick,salir(){
    if(bus)receptores.set(bus,null);
    publicar(null);otros.clear();vistos.clear();
  }};
}
