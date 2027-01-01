// Cada embarque publica la huella de su recibo, no el recibo. Un reenvío
// debe abrir todos los compromisos de la lista local en el mismo orden.
export async function compromiso(recibo){
  const bytes=new TextEncoder().encode(recibo);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

export const esRecibo=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
export const esMarca=x=>typeof x==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(x);
export function completa({grupo,acta,recibo}){
  return Array.isArray(acta)&&acta.length===grupo.length&&acta.every(esRecibo)&&
    new Set(acta).size===acta.length&&acta.includes(recibo);
}
export async function verificar(prueba,acta){
  if(!completa({...prueba,acta}))return false;
  const marcas=await Promise.all(acta.map(compromiso));
  return marcas.every((valor,i)=>valor===prueba.grupo[i]);
}

// La última decisión sigue disponible tras bajar, incluso fuera del panel.
// La solicitud no lleva el identificador de compra ni información del saldo.
export function responder(ctx,estado){
  ctx.bus.on('net:msg',({type,from,data})=>{
    if(type!=='salitre:consulta'||!ctx.peers.has(from)||!esMarca(data))return;
    const {pasaje,ultimaActa}=estado();
    for(const prueba of [pasaje?.prueba,ultimaActa]){
      if(prueba?.acta&&prueba.grupo[0]===data){
        ctx.net.direct?.(from,'salitre:acta',{marca:data,acta:prueba.acta});
        break;
      }
    }
  });
}
