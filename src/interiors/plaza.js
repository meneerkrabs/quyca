// Identificador y nombre: © OpenStreetMap contributors, ODbL 1.0.
// La puerta se ajusta al bloque del juego, no a una entrada real.
export const plaza = {
  id:'w374898224', nombre:'New Point Plaza', tipo:'pequeño', puerta:[2619.15,-4733.5,-2.863293],
  horario:[0,24], festivo:[0,24], ancho:8, fondo:18, color:'#126770', lema:'Paseo de las olas',
  mesa:{x:1.86,z:-15},
  locales:[
    {z:-3,lado:-1,tipo:'Ropa',nombre:'Hilo de Mar',color:'#a23b54',accion:['Shirt wisselen','Cambiar camiseta'],opciones:['Camiseta coral','Camiseta turquesa']},
    {z:-6,lado:1,tipo:'Taller',nombre:'Un Nudo Más',color:'#19527b',accion:['Armband repareren','Arreglar pulsera'],opciones:['Pulsera de hilo reparada']},
    {z:-9,lado:-1,tipo:'Perfumes',nombre:'Brisa Dulce',color:'#753c73',accion:['Cadeau kiezen','Elegir regalo'],opciones:['Perfume de coco','Perfume de jazmín']},
    {z:-12,lado:1,tipo:'Helados',nombre:'Bola de Sol',color:'#b34a23',accion:['IJs eten','Comer helado de mango'],energia:15},
    {z:-15,lado:-1,tipo:'Café',nombre:'Taza y Marea',color:'#68452f',accion:['Koffie bestellen en zitten','Pedir un tinto y sentarse'],energia:10,silla:true},
  ],
};
export const counter = (shop,z) => shop.locales.find(l=>Math.abs(l.z-z)<=1.5);
export function shirtColor(items) {
  const top=items.find(f=>f.id==='paseo:Ropa');
  return top ? (top.name==='Camiseta coral'?'#ef7564':'#29bfb3') : undefined;
}
const itemId = l => 'paseo:'+l.tipo;
export function choice(items,l) {
  const current=items.find(f=>f.id===itemId(l));
  if (!l.opciones) return '';
  if (current && l.opciones.length===1) return null;
  return l.opciones[(l.opciones.indexOf(current?.name)+1)%l.opciones.length];
}
export function serve(s,l) {
  const name=choice(s.found,l);
  if (name===null) return false;
  if (name) {
    const id=itemId(l), index=s.found.findIndex(f=>f.id===id);
    s.found[index<0?s.found.length:index]={id,name,kind:l.tipo};
  } else s.energy=Math.min(100,s.energy+l.energia);
  return true;
}
export function mapText(shop,z) {
  const here=counter(shop,z);
  return [shop.nombre+' · Plano ficticio', z< -16.5?'● Fondo':'', ...shop.locales.slice().reverse().map(l=>
    (l===here?'● ':'')+(l.lado<0?'← ':'')+l.tipo+(l.lado>0?' →':'')),
    (z> -1.5?'● ':'')+'Entrada / salida', '● Usted está aquí'].filter(Boolean).join('\n');
}
export function visitorsAt(p,crowd,low,dt) {
  p.time=(p.time??0)+dt;
  const add=(id,x,z,yaw,look,clip='idle')=>{
    if (Math.hypot(p.x-x,p.z-z)>.75) crowd.add({id,x,y:0,z,yaw,look,clip,speed:1});
  };
  const phase=p.time%24;
  add('paseo',-.95,-2-Math.min(phase,24-phase),phase<12?Math.PI:0,9,'walk');
  add('fila',1.45,-12,Math.PI/2,4);
  const {x,z}=p.shop.mesa;
  add('mesa',x+.69,z,-Math.PI/2,12,'sit');
  if (!low) {
    add('turno',.72,-12,Math.PI/2,8);
    for (const [i,l] of p.shop.locales.entries()) add('local'+i,3.54*l.lado,l.z,-l.lado*Math.PI/2,5+i);
  }
}
