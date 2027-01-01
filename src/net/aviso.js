// Antes del consentimiento no hace falta ni descargar el transporte.
export function inicio(ctx,cargar) {
  const clave=ctx.test?'quyca.test.red':'quyca.red';
  let modo;
  try {modo=JSON.parse(localStorage.getItem(clave))?.modo} catch {}
  if(/^#wereld=[a-f0-9-]{36}&sleutel=[a-f0-9-]{36}$/.test(location.hash) ||
    ['publico','privado','solo'].includes(modo)) return cargar();
  const panel=document.createElement('section'),t=ctx.t;
  panel.className='net-panel';
  panel.style.cssText='position:fixed;z-index:20;top:24%;left:50%;transform:translateX(-50%);width:min(380px,94vw);box-sizing:border-box;padding:18px;background:#052535f5;color:white;border-radius:18px;pointer-events:auto;text-align:center';
  const texto=document.createElement('p');
  texto.textContent=t('Je speelt rechtstreeks met onbekenden. Zij kunnen je IP-adres, naam en positie in het spel zien.',
    'Te conectas directamente con desconocidos. Pueden ver tu dirección IP, nombre y posición en el juego.');
  panel.append(texto);
  function boton(modo,label) {
    const b=document.createElement('button');b.textContent=label;b.className='net-'+modo;
    b.style.cssText='margin:3px;padding:12px;border-radius:20px;border:1px solid #9ed9d2;background:#0b4656;color:white;cursor:pointer';
    b.onclick=()=>{
      ctx.cerrarAviso();
      ctx.modoInicial=modo;
      cargar();
    };
    panel.append(b);return b;
  }
  const principal=boton('publico',t('Openbaar spelen','Jugar en público'));
  principal.style.cssText+=';font-weight:bold;color:#072c37;background:#85f2cc';
  boton('solo',t('Alleen spelen','A solas'));
  ctx.netOpen=ctx.avisoPublico=true;
  ctx.cerrarAviso=()=>{
    panel.remove();ctx.netOpen=ctx.avisoPublico=false;delete ctx.cerrarAviso;
    document.querySelector('.game-net')?.focus();
  };
  ctx.hud.append(panel);principal.focus();
}
