import * as T from 'three';
import { room, workshop } from '../interiors/scene.js';
import { color } from './fachadas.js';

const tiendas=['descuento','supermercado','hipermercado','tienda','farmacia'];
const comidas=['corrientazo','cadena','café','panadería'];
export function acciones(l) {
  if (!l.puerta || l.estado!=='registrado') return null;
  const f=l.formato;
  if(tiendas.includes(f)) return ['Water kopen','Comprar agua',1500];
  if(comidas.includes(f)) return ['Eten','Comer',6000];
  if(['hotel','hostal'].includes(f)) return ['Slapen','Dormir',24000];
  if(f==='gasolinera') return ['Tanken','Tanquear',10000];
  if(['templo','museo','estadio','escuela','hospital'].includes(f)) return ['Rondkijken','Mirar alrededor',0];
  return null;
}
export function plantilla(l) {
  const f=l.formato, ancho=Math.max(6,Math.min(14,Math.floor(Math.sqrt(l.area)))), fondo=ancho+2;
  const estantes=[], compra=tiendas.includes(f), mostrador=f==='tienda'||f==='farmacia';
  if(compra || f==='panadería' || f==='gasolinera') {
    const productos=f==='panadería'?['pan','cafe']:f==='farmacia'?['agua']:['agua','arroz','jugo','pan'];
    estantes.push([0,-fondo+.55,ancho-1,...productos]);
    if(compra&&!mostrador) for(let z=-4;z>-fondo+2;z-=f==='hipermercado'?2:3)
      for(const lado of [-1,1]) estantes.push([lado*ancho*.3,z,ancho*.32,'limon','mango']);
  }
  return {ancho,fondo,color:color(l),lema:f.toUpperCase(),estantes,mostrador,carton:f==='descuento',
    sinCaja:!(compra||comidas.includes(f)||f==='gasolinera'),caja:[ancho/2-1.3,-2,2]};
}
export function sala(l) {
  const datos=plantilla(l), f=l.formato, campo=f==='estadio';
  const root=campo?new T.Group():room(datos);
  const {box,round,finish}=workshop(root), {ancho:w,fondo:d}=datos;
  const madera='#915533',oro='#efb44c',blanco='#fff8dd',azul=datos.color;
  if(campo) {
    for(let i=0;i<10;i++)box(0,-.07,-5-i*9,60,.12,9,i%2?'#358243':'#429455');
    for(const lado of [-1,1]) {
      box(lado*28,.01,-46,.14,.02,84,blanco);
      for(let i=0;i<12;i++) box(lado*(31+i),i*.52,-46,1,.6,84,i%2?azul:oro);
      for(const z of [-4,-88])box(lado*3.6,1.2,z,.14,2.4,.14,blanco);
    }
    for(const z of [-4,-88])box(0,2.4,z,7.3,.14,.14,blanco);
    for(const z of [-4,-46,-88])box(0,.01,z,56,.02,.14,blanco);
  }
  if(f==='templo') {
    box(0,.15,-d+1,w-1,.3,1.8,madera);box(0,.92,-d+1,1,.9,.6,oro);
    for(let z=-2;z>-d+2;z-=1.55) for(const lado of [-1,1]) {
      box(lado*w*.3,.27,z,w*.32,.54,.52,madera);
      box(lado*w*.3,.71,z+.2,w*.32,.48,.1,madera);
    }
  }
  if(f==='museo') for(const lado of [-1,1]) for(let z=-3;z>-d+1;z-=2.6) {
    const x=lado*w*.31;
    box(x,.47,z,1,.94,1,blanco);
    for(let i=0;i<6;i++) round(x+.22*Math.cos(i+z),1+i*.17,z,.42,.34,.42,i%2?oro:azul);
  }
  if(['hotel','hostal','hospital'].includes(f)) for(const lado of [-1,1]) {
    const x=lado*w*.29;
    for(let y=.48;y<=(f==='hostal'?2.1:.48);y+=1.5){
      box(x,y/2,-d+2,1.5,y,2.4,madera);box(x,y+.12,-d+2,1.52,.24,2.4,blanco);
      box(x,y+.29,-d+2.32,1.55,.11,1.72,f==='hospital'?'#66bdbb':azul);
      round(x,y+.36,-d+1.14,1.3,.27,.6,blanco);
    }
    if(f==='hospital')box(x,1.93,-d+.15,1.4,.84,.1,'#397875');
    else {box(x,1.97,-d+.12,1.45,1.1,.15,oro);box(x,1.97,-d+.22,1.32,.97,.06,'#226872');}
  }
  if(comidas.includes(f)||f==='escuela') {
    if(f==='escuela')box(0,1.67,-d+.12,w*.68,1.43,.08,'#165441');
    for(let z=-3.6;z>-d+1.5;z-=2.2) for(const lado of [-1,1]) {
      const x=lado*w*.29;
      box(x,.4,z,.15,.8,.15,madera);box(x,.82,z,1.42,.09,.85,f==='cadena'?oro:madera);
      box(x,.28,z+.7,.54,.56,.52,azul);box(x,.76,z+.93,.54,.5,.07,azul);
      if(f==='escuela')box(x,.89,z,.51,.04,.35,blanco);
      else {round(x,.9,z,.61,.09,.54,blanco);round(x,.985,z,.45,.15,.33,f==='café'?madera:oro);}
    }
  }
  return finish();
}
