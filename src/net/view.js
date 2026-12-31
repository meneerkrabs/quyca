// Eén geometrie voor alle carrosserieën, wielen en bestuurders.
const shapes = { auto:[1.8,4.1], taxi:[1.8,4.2], golfkar:[1.4,2.5], motor:[.55,2], scooter:[.5,1.6] };
export function view({THREE:T,scene,peers}) {
  const labels = new Map(), part = new T.Object3D(), color = new T.Color();
  const boxes = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 19*10);
  boxes.count = 0; boxes.frustumCulled = false; scene.add(boxes);
  function tag(name, tint) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const g = canvas.getContext('2d');
    g.fillStyle = '#071e30dd'; g.fillRect(0,0,512,96);
    g.fillStyle = tint; g.fillRect(0,0,512,9);
    g.fillStyle = 'white'; g.font = 'bold 46px system-ui'; g.textAlign = 'center'; g.fillText(name,256,68,486);
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(new T.SpriteMaterial({map}));
    sprite.scale.set(3.2,.6,1); scene.add(sprite);
    return sprite;
  }
  return () => {
    for (const [id,s] of labels) if (!peers.has(id)) {
      scene.remove(s); s.material.map.dispose(); s.material.dispose(); labels.delete(id);
    }
    let n = 0;
    for (const [id,p] of peers) {
      if (!labels.has(id)) {
        p.color = `hsl(${Array.from(id).reduce((v,c) => (v*31+c.charCodeAt(0))%360,0)},82%,62%)`;
        const s = tag(p.name,p.color); s.userData.tint = p.color; labels.set(id,s);
      }
      const s = labels.get(id); p.color = s.userData.tint;
      s.position.set(p.x,p.y+2.65,p.z);
      const box = (x,y,z,w,h,d,c) => {
        part.rotation.y = p.yaw; part.scale.set(w,h,d);
        part.position.set(p.x,p.y+y,p.z); part.translateX(x); part.translateZ(z); part.updateMatrix();
        boxes.setMatrixAt(n,part.matrix); boxes.setColorAt(n++,color.set(c));
      };
      const size = p.mode === 'voet' ? null : shapes[p.vehicle];
      if (size) {
        const [w,d] = size;
        box(0,.58,0,w,.56,d,p.color);
        for (const side of [-1,1]) {
          for (const x of w < 1 ? [0] : [-w/2,w/2]) box(x,.28,side*d*.32,.2,.55,.52,0x202632);
          box(side*w*.34,.61,-d/2,.16,.13,.06,0xfffada);
        }
        if (w > 1) {
          box(0,1.21,.1,w*.88,.72,d*.58,0x23465a);
          box(0,1.63,.1,w*.94,.12,d*.62,p.vehicle === 'taxi' ? 0xffc800 : p.color);
          continue;
        }
      } else for (const x of [-.13,.13]) box(x,.4,0,.2,.8,.25,0x233753);
      box(0,1.14,0,.52,.78,.34,p.color); box(0,1.72,0,.36,.38,.36,0xb47853);
    }
    boxes.count = n;
    if (n) { boxes.instanceMatrix.needsUpdate = true; boxes.instanceColor.needsUpdate = true; }
  };
}
