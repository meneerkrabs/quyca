import * as T from 'three';

// Sotobosque estimado, estable en metros nacionales. Sólo en taludes no urbanos.
export function ladera(ctx) {
  const {world,player,origen}=ctx;
  const paso=ctx.quality==='laag'?6:4, limite=ctx.quality==='laag'?96:280;
  let lote, a, b, ox, oz, vias;
  const matriz=new T.Object3D(), color=new T.Color();
  function crear() {
    const mapa=new T.TextureLoader().load('./data/parques/copas.webp');
    mapa.colorSpace=T.SRGBColorSpace;
    const hojas=new T.MeshLambertMaterial({map:mapa,side:T.DoubleSide,alphaTest:.32});
    const geo=new T.PlaneGeometry(1,1), uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(uv.getX(i)*.99+2)/3,uv.getY(i)*.99/2);
    lote=new T.InstancedMesh(geo,hojas,limite);
    lote.frustumCulled=false;
    ctx.scene.add(lote);
  }
  return (noche,ciudad) => {
    const activo=noche>0 && player.y>550 && player.y<3700 && ciudad<.65;
    if (lote) lote.visible=activo;
    if (!activo) return;
    if (!lote) crear();
    lote.material.color.set(0x799858).multiplyScalar(.96-.26*ctx.weather.wet);
    const i=Math.floor(player.x/12),j=Math.floor(player.z/12);
    if (a===i && b===j && origen.x===ox && origen.z===oz && vias===world.roads) return;
    a=i; b=j; ox=origen.x; oz=origen.z; vias=world.roads;
    lote.count=0;
    const h=world.height;
    for(let u=-48;u<=48;u+=paso) for(let v=-48;v<=48 && lote.count<limite;v+=paso) {
      const k=(Math.imul(i*12+u,1597334677)^Math.imul(j*12+v,3812015801))>>>0;
      const x=i*12+u+k%37/17, z=j*12+v+k%67/31;
      const dx=h(x+1,z)-h(x-1,z), dz=h(x,z+1)-h(x,z-1);
      if (dx*dx+dz*dz<.92 || ctx.drive.space.at(x,z)) continue;
      const y=h(x,z), alto=1.8+k%91*.047;
      if (!Number.isFinite(y)) continue;
      matriz.position.set(x-ox,y+.21*alto,z-oz);
      matriz.scale.set(alto*1.31,alto,1);
      matriz.rotation.set(0,Math.atan2(-dx,-dz),.26*Math.sin(k));
      matriz.updateMatrix();
      lote.setMatrixAt(lote.count,matriz.matrix);
      lote.setColorAt(lote.count++,color.setScalar(.43+k%23*.027));
    }
    lote.instanceMatrix.needsUpdate=true;
    if (lote.instanceColor) lote.instanceColor.needsUpdate=true;
  };
}
