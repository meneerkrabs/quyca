import * as T from 'three';

// Un lote por estación, con el eje +Z hacia el exterior de la vía.
function construir(l) {
  const puntos=[], colores=[];
  function caja(x,y,z,a,b,c,color) {
    const g=new T.BoxGeometry(a,b,c).translate(x,y,z);
    const rgb=new T.Color(color);
    for (const i of g.index.array) {
      puntos.push(...g.attributes.position.array.subarray(i*3,i*3+3));
      colores.push(rgb.r,rgb.g,rgb.b);
    }
    g.dispose();
  }
  const verde=0x087f77, blanco=0xfff4da, negro=0x162938;
  // La losa comparte la cota física del vehículo. El zócalo cubre el hueco
  // que puede dejar la triangulación del terreno al lado de la rasante.
  const hormigon=0x89877c;
  if (l.grande) {
    caja(0,-1.55,0,6.7,3.1,6.7,hormigon);
    caja(0,4,0,6.6,.38,6.6,verde);
    caja(0,3.75,0,6.5,.14,6.5,blanco);
    for (const x of [-2.7,2.7]) caja(x,1.9,2.65,.25,3.8,.25,blanco);
  } else {
    caja(0,-1.55,0,3.5,3.1,2.35,hormigon);
    caja(0,-1.55,1.98,2.7,3.1,2.12,hormigon);
  }
  caja(0,.09,2.5,1.9,.2,.88,0xfdb93f);
  caja(0,.92,2.5,.85,1.64,.54,blanco);
  caja(0,.51,2.5,.86,.65,.56,verde);
  caja(0,1.35,2.2,.68,.42,.08,negro);
  caja(0,1.38,2.15,.5,.16,.03,0x83eed0);
  caja(.5,.95,2.48,.1,1,.12,negro);
  // Islero uniformado junto a la manguera.
  for (const x of [-1.16,-.92]) caja(x,.46,2.36,.17,.92,.23,negro);
  caja(-1.04,1.14,2.36,.51,.59,.28,verde);
  caja(-1.04,1.62,2.36,.29,.34,.29,0xbb7959);
  caja(-1.04,1.8,2.31,.35,.12,.42,verde);
  for (const x of [-1.35,-.73]) caja(x,1.09,2.36,.13,.59,.18,0xbb7959);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(puntos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colores,3));
  const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}));
  // En el borde angosto el surtidor queda al costado, no cuesta abajo.
  m.rotation.y=Math.atan2(l.dx,l.dz)+(l.grande ? 0 : Math.PI/2);
  const c=document.createElement('canvas'); c.width=512; c.height=144;
  const a=c.getContext('2d'); a.fillStyle='#112932'; a.fillRect(0,0,512,144);
  a.font='bold 36px sans-serif'; a.fillStyle='#ffcc55';
  a.fillText(`CORRIENTE   $${l.tarifa.corriente}`,16,44);
  a.fillStyle='white'; a.fillText(`ACPM             $${l.tarifa.acpm}`,16,89);
  a.font='24px sans-serif'; a.fillText(`${l.tarifa.estimado?'ESTIMADO':'REFERENCIA'} · COP/gal · ENE 2027`,16,128);
  const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace;
  const cartel=new T.Sprite(new T.SpriteMaterial({map}));
  cartel.scale.set(2.7,.76,1); cartel.position.set(0,2.4,2.5); m.add(cartel);
  return m;
}
export function surtidor(ctx) {
  let id,m;
  return l=>{
    if (id!==l?.id) {
      if (m) {
        m.removeFromParent(); m.geometry.dispose(); m.material.dispose();
        m.children[0].material.map.dispose(); m.children[0].material.dispose();
      }
      id=l?.id; m=l && construir(l);
      if (m) ctx.scene.add(m);
    }
    if (!m) return;
    const h=ctx.drive.space.ground(l.x,l.z);
    m.visible=Number.isFinite(h);
    if (m.visible) m.position.set(l.x-(ctx.origen?.x||0),h,l.z-(ctx.origen?.z||0));
  };
}