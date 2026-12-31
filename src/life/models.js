// Modellen in meters, lokale neus naar +Z. Eén instanced buffer per grondvorm.
const ink=0x232132, glass=0x32637b, cream=0xffefd0, gold=0xffac15;
const shirts=[0xf44b44,0x10b5ad,0xffad22,0x436bd7], skin=[0x89482d,0xc57b4e,0x673522,0xe8a679];
const sides=[-1,1];
export function models({THREE:T,scene,world}) {
  const mat=new T.MeshLambertMaterial(), root=new T.Object3D(), piece=new T.Object3D(), color=new T.Color();
  const batches=[];
  function batch(geometry,n) {
    const mesh=new T.InstancedMesh(geometry,mat,n);
    mesh.name='life:'+geometry.type; mesh.frustumCulled=false; mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); batches.push(mesh); scene.add(mesh);
    return (tint,x,y,z,w,h,d,rx=0,rz=0)=>{
      piece.position.set(x,y,z); piece.scale.set(w,h,d); piece.rotation.set(rx,0,rz); piece.updateMatrix();
      piece.matrix.premultiply(root.matrix);
      mesh.setMatrixAt(mesh.count,piece.matrix); mesh.setColorAt(mesh.count++,color.setHex(tint));
    };
  }
  const box=batch(new T.BoxGeometry(),4096), gem=batch(new T.IcosahedronGeometry(.5),2048);
  const wheel=batch(new T.CylinderGeometry(.5,.5,1,8).rotateZ(Math.PI/2),256);
  function human(a,t,ride=false,seat=0) {
    const i=a.variant??(a.id+seat)%4, sit=a.sit||ride, y=ride?1.05:sit?.45:.99;
    const swing=ride?0:Math.sin(t*7)*Math.min(1,Math.hypot(a.vx,a.vz));
    if(a.sit && !a.home.beach) box(0x906042,0,.18,0,.48,.35,.43);
    box(shirts[i],0,y+.22,0,.4,.56,.26);
    gem(skin[i],0,y+.68,.02,.39,.46,.38);
    const helmet=ride && a.helmet && seat===0;
    gem(helmet?cream:ink,0,y+.8,-.02,helmet?.49:.4,helmet?.45:.28,helmet?.5:.41);
    if(helmet) box(glass,0,y+.71,.19,.35,.15,.09);
    else if(ride) for(const s of sides) gem(ink,.076*s,y+.69,.177,.035,.05,.035);
    for(const s of sides) {
      const wave=s===1 && a.wave, rot=wave?2.55+.38*Math.sin(9*t):0;
      box(skin[i],s*.255+.3*Math.sin(rot),y+.39-.29*Math.cos(rot)+(ride?.19:0),ride?.25:-s*swing*.12,.12,.59,.13,ride?-1.23:s*swing*.45,rot);
      const leg=s*(ride && a.helmet!==undefined?.265:.115);
      box(ink,leg,y-(sit?.07:.48),sit?.22:s*swing*.16,.17,sit?.48:.9,.19,sit?-1.45:-s*swing*.37);
      if(sit) box(ink,leg,y-.25,.36,.16,.4,.16);
      box(cream,leg,sit?y-.4:.08,sit?.395:s*swing*.32+.04,.18,.12,.27);
    }
  }
  const offset=new T.Matrix4(), frame=new T.Matrix4();
  function drawCar(c,t) {
    const bike=c.r<.6, bus=c.kind==='bus', cart=c.kind==='golfkar';
    const paint=c.kind==='taxi'?gold:bus?0x09a992:shirts[c.id%4];
    if(bike) {
      for(const s of sides) wheel(ink,0,.3,s*.64,.18,.59,.59);
      box(paint,0,.55,0,.44,.46,1.23); box(ink,0,.84,-.31,.44,.17,1.16);
      box(paint,0,.92,.58,.38,.67,.19,-.19); gem(cream,0,1.15,.74,.28,.24,.17);
      box(ink,0,1.17,.48,.82,.07,.09);
      if(c.armHelmet) {
        gem(cream,.39,1.16,.31,.43,.42,.43);
        box(glass,.4,1.17,.49,.32,.13,.08);
        box(ink,.34,1.34,.32,.055,.22,.055);
      }
      if(c.groceries) {
        box(0xc78e4a,-.36,.82,.22,.32,.42,.35);
        for(const s of sides) {
          box(cream,-.36,1.1,.22+s*.1,.035,.25,.04,-s*.5);
          gem(s>0?gold:0x70ab36,-.38,1.04,.22+s*.08,.19,.21,.18);
        }
      }
      frame.copy(root.matrix);
      for(let seat=0;seat<=c.passengers;seat++) {
        root.matrix.multiplyMatrices(frame,offset.makeTranslation(0,seat?.015:-.05,.05-seat*.415));
        human(c,t,true,seat);
      }
      return;
    }
    const w=c.r*2,d=(c.end+c.r)*2,h=bus?1.65:cart?.63:.93;
    for(const s of sides) for(const j of sides) wheel(ink,s*(w/2-.08),.33,j*d*.32,.24,.66,.66);
    box(paint,0,h/2+.32,0,w,h,d);
    if(cart) {
      for(const s of sides) for(const j of sides) box(ink,s*.64,1.46,j*.94,.06,1.2,.06);
      box(ink,0,1.17,-.62,1.2,.57,.16); human(c,t,true);
    } else box(glass,0,h+.61,-.08,w*.9,.63,d*(bus?.94:.62));
    box(cart?cream:paint,0,cart?2.07:h+.97,-.08,w*.96,.11,d*(bus?.97:cart?.94:.61));
    if(c.kind==='taxi') box(cream,0,2.03,0,.55,.21,.24);
    for(const s of sides) {
      box(cream,s*w*.32,.78,d/2,.32,.19,.04); box(0xf02822,s*w*.32,.78,-d/2,.32,.19,.04);
      if(!cart) for(let j=bus?-3:0;j<=(bus?3:0);j++) box(ink,s*w*.45,h+.6,j*.83,.06,.65,.09);
    }
  }
  function animal(a,t) {
    const k=a.kind, flap=Math.sin(t*6);
    if(a.air) {
      const pel=k==='pelikaan', body=pel?cream:ink;
      gem(body,0,0,0,.35,.33,.96); gem(pel?gold:0xde382a,0,.05,.52,.18,.21,pel?.66:.26);
      for(const s of sides) box(body,s*.59,.15*flap,0,1.23,.07,.38,0,s*.28*flap);
    } else if(a.water) {
      const ray=k==='rog';
      gem(ray?glass:gold,0,0,0,ray?1.25:.14,ray?.11:.24,ray?.87:.43);
      box(ink,.05*flap,0,ray?-.65:-.23,.055,ray?.04:.15,ray?.87:.14);
    } else if(k==='krab') {
      gem(0x39273b,0,.115,0,.39,.21,.29);
      for(const s of sides) {
        gem(0x743646,s*.19,.17,.14,.16,.16,.19);
        gem(gold,s*.075,.207,.085,.041,.052,.04);
        for(let j=-1;j<=1;j++) box(ink,s*.19,.065,j*.075+.018*flap,.2,.038,.036,0,-s*.54);
      }
    } else {
      const hen=k==='kip', dog=k==='hond', ig=k==='leguaan';
      const tint=hen?cream:ig?0x699339:dog?0xb36937:0x726368, y=ig?.14:dog?.49:.28;
      gem(tint,0,y,0,.32,ig?.18:.37,dog?.82:.54);
      gem(tint,0,y+(ig?.04:.19),dog?.4:.27,.29,.31,.3);
      if(hen) { gem(0xe53629,0,.64,.29,.11,.19,.14); gem(gold,0,.46,.43,.12,.1,.17); }
      else {
        box(tint,0,y+(ig?0:.14),dog?-.47:-.38,.078,.09,ig?.67:.46,ig?0:1.01+flap*.25);
        if(!ig) for(const s of sides) gem(ink,.1*s,y+.32,dog?.39:.27,.1,.17,.1);
      }
      for(const s of sides) for(const j of sides) box(hen?gold:tint,s*.11,y/2,j*(hen?.03:.16),.065,y,.065,j*s*.3*flap);
    }
  }
  let time=0;
  return (dt,cars,actors)=>{
    time+=dt;
    for(const b of batches) b.count=0;
    for(const group of [cars,actors]) for(const a of group) {
      const t=time+(a.phase||0), car=group===cars;
      const lift=car?.15:a.kind==='krab'?.13:.025;
      const y=a.air?14+6*Math.sin(t*.17):a.water?.06:world.height(a.x,a.z)+lift;
      root.position.set(a.x,y+(a.jump?.58*Math.sin(a.jump*Math.PI/.55):0),a.z);
      root.rotation.set(0,Math.atan2(a.dx,a.dz),0); root.updateMatrix();
      if(!a.air && !a.water && !a.jump) {
        const r=a.r;
        gem(0x5f5148,0,.002,0,2*r,.024,car?2*(r+a.end):1.6*r);
      }
      if(a.fall>0) {
        const lean=Math.min(1,(2.5-a.fall)/.38,a.fall/.68);
        root.rotation.z=1.38*lean; root.position.y+=.22*lean; root.updateMatrix();
      }
      if(car) drawCar(a,t);
      else if(a.kind==='mens') human(a,t);
      else animal(a,t);
    }
    for(const b of batches) if(b.count) { b.instanceMatrix.needsUpdate=true; b.instanceColor.needsUpdate=true; }
  };
}
