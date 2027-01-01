import { buscar, catalogo, cercano, cubierto, punto } from './buscar.js';
import { raizLugares, FIRMA_LUGARES } from '../lugares/publicado.js';

// Adaptador de #178: el proveedor consulta su índice local; no recibe una URL.
export function sitios(consultar) {
  return {
    async buscar(texto) {
      const filas=await consultar(texto);
      return filas.filter(l=>!l.restringido && Number.isFinite(l.x) && Number.isFinite(l.z))
        .map(({nombre,municipio,x,z})=>{
          const lat=13.5-z/111195.1, lon=x/110585.9-81.9;
          return {sitio:nombre,nombre,departamento:municipio?.replace(/ Distrito Capital - Municipio$/,''),lon,lat,id:`${lat.toFixed(6)},${lon.toFixed(6)}`};
        });
    },
  };
}
let publicada;
function nacional() {
  const raiz=raizLugares(new URLSearchParams(location.search));
  if (!raiz) return [];
  publicada ??= import('../lugares/carga.js').then(({fuente})=>fuente(raiz,FIRMA_LUGARES));
  return [sitios(async texto=>(await publicada).consultar(texto))];
}
export async function cargar(fuentes=nacional()) {
  const [datos,mascara] = await Promise.all([
    fetch('./data/cabeceras.json').then(r=>r.json()),
    fetch('./data/cobertura.bin').then(r=>r.arrayBuffer()),
  ]);
  if (mascara.byteLength!==3800) throw Error('Cobertura incompleta');
  const bits=new Uint8Array(mascara), lista=catalogo(datos.filas);
  const cubre=l=>cubierto(bits,l.lon,l.lat);
  const disponibles=lista.filter(cubre);
  const isla=lista.find(l=>l.id==='88001');
  return {
    buscar:q=>buscar(lista,q).sort((a,b)=>Number(b===isla)-Number(a===isla)),
    // La descarga del índice nacional no debe retrasar los municipios. Falla: lanza el error.
    haySitios:q=>fuentes.length>0 && q.length>=3 && !punto(q),
    async sitios(q) {return (await Promise.all(fuentes.map(f=>f.buscar(q)))).flat();},
    enMapa:cubre,
    destino(l) {
      if (l.lon>-81.77 && l.lon< -81.67 && l.lat>12.47 && l.lat<12.61 && l!==isla) return isla;
      return cubre(l)?l:cercano(disponibles,l);
    },
    recientes(ids) {
      return Array.isArray(ids)?ids.map(id=>lista.find(l=>l.id===id)??punto(id)).filter(Boolean):[];
    },
    azar:()=>disponibles[Math.floor(Math.random()*disponibles.length)],
    mapa(canvas,elegir) {
      canvas.width=640; canvas.height=570;
      const g=canvas.getContext('2d');
      g.translate(80,0);g.scale(3,3);
      g.fillStyle='#26706c';
      for(let n=0;n<30400;n++) if (bits[n>>3] & (1<<(n%8))) g.fillRect(n%160,Math.floor(n/160),1,1);
      g.font='bold 7px system-ui';g.fillStyle='#ffe2a0';
      for(const id of ['11001','05001','76001','13001','91001','88001']) {
        const l=lista.find(l=>l.id===id),x=(l.lon+82)*10,y=(14-l.lat)*10;
        g.beginPath();g.arc(x,y,1.5,0,Math.PI*2);g.fill();
        g.fillText(l.nombre.split(',')[0],x+3,y+2);
      }
      canvas.onclick=e=>{
        const r=canvas.getBoundingClientRect();
        const lon=(640*(e.clientX-r.left)/r.width-80)/30-82, lat=14-19*(e.clientY-r.top)/r.height;
        elegir(punto(`${lat.toFixed(5)},${lon.toFixed(5)}`));
      };
    },
  };
}