import { sculpt } from './sculpt.js';

// Medidas en centímetros. El macho del lobito toma tonos azules en el cortejo.
export function lagartija(kind) {
  const anolis = kind === 'anolis';
  return sculpt(({ tube, oval, point, face }) => {
    if (kind === 'lagartija') {
      tube(2, 0xffffff, [[1,.2,-19,.08],[0,1,-3,1],[0,1.4,3,1],[0,2,6,.4]], 4);
      for (const s of [-1,1]) for (const f of [-1,1])
        point(0xffffff, [0,1,2*f], [s*3,0,3*f], .45);
      return;
    }
    if (!anolis) {
      const borde = t => [1.68*Math.cos(t),.03,5.4*Math.sin(t)];
      for (let i=0;i<12;i++) face(0xb59d78,[0,.03,0],borde(i*Math.PI/6),borde((i+1)*Math.PI/6),13);
    }
    const back = anolis ? 0xbd864d : 0x407987, side = anolis ? 0x995f32 : 0x1558a1;
    const belly = anolis ? 0xf7d484 : 0x73dded;
    const body = anolis ? [[0,1,-4,.64],[0,1.6,-2,.95,1.15],[0,2,1,.85,1.1],
      [0,2.8,2.7,.62,.85],[0,3.65,3.9,1,1],[0,3.85,4.8,.87,.85],[0,3.7,6.4,.26,.32]] :
      [[0,.88,-4,.82],[0,1.17,-2,1.21,1],[0,1.3,1.5,1.06,.93],[0,1.63,2.7,.83,.76],
       [0,1.9,3.65,1.1,1],[0,2,4.7,.9,.81],[0,1.88,6.15,.35,.28]];
    tube(2, (i,j) => {
      if (j>=7 && j<=10) return belly;
      if (!anolis && i<5 && (j===1 || j===4)) return 0x9fe1ca;
      return j>=1 && j<=4 ? back : side;
    }, body, 12);
    tube(2, (i,j) => j<4 ? back : side, [
      [1.5,.15,-20,.065],[2.2,.23,-17,.16],[1.85,.33,-14,.24],[.6,.45,-11,.35],
      [0,.63,-8,.47],[0,.85,-5,.62],body[0]], 8, 17);
    if (anolis) {
      // Abanico gular: los radios se pliegan hacia la mandíbula en el sombreador.
      const arc = [[0,3.5,5],[0,2,4.9],[0,1,4.4],[0,.55,3.5],[0,.65,2.7],[0,1.1,2],[0,2,1.2]];
      for (let i=1;i<arc.length;i++) face(i%2 ? 0xf34a0c : 0xff7015,[0,3,3.4],arc[i-1],arc[i],18);
    }
    for (const s of [-1,1]) {
      const y = anolis ? 4 : 2.2;
      oval(back,s*.84,y,4.25,.33,.51,.52);
      oval(0xf6bb4d,s*1.08,y,4.25,.18,.33,.32);
      oval(0x211925,s*1.21,y,4.27,.09,.23,.22);
      oval(0xfff7dd,s*1.28,y+.1,4.34,.04,.06,.06,0,4);
      point(0x392626,[s*.91,y-.45,4.3],[s*.3,y-.39,6.1],.059);
      for (const f of [-1,1]) {
        const id = s*f>0 ? 1 : 2, z = f>0 ? 1.65 : -2.85, w = f>0 ? 2.38 : 3.2;
        tube(0,side,[[s*.61,f>0 && anolis ? 2 : 1.22,z,.42],
          [s*(w-.58),1.08,z-f*1.22,.33],[s*w,.19,z,.17]],6,id);
        for (let j=-2;j<=2;j++) {
          const tip=[s*(w+.61+j*.35),.07,z+1.26-j*j*.16];
          point(back,[s*w,.18,z],tip,.102,id);
          if (anolis) point(0xd7a461,tip,[tip[0],.05,tip[2]+.19],.091,id);
        }
      }
    }
  });
}
