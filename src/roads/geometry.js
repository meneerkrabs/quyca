export const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
export const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);

export function smoothLine(line, fixed) {
  const out = [line[0]];
  for (let i=1;i<line.length-1;i++) {
    const a = line[i-1], b = line[i], c = line[i+1];
    const l = length(a,b), r = length(b,c), d = Math.min(4,l*.32,r*.32);
    if (fixed.has(b.join()) || d < .3 || length(a,c) > .999*(l+r)) {
      out.push(b); continue;
    }
    const start = mix(b,a,d/l), end = mix(b,c,d/r);
    for (let j=0;j<=4;j++) {
      const t = j/4;
      out.push(mix(mix(start,b,t),mix(b,end,t),t));
    }
  }
  out.push(line.at(-1));
  return out.filter((p,i) => !i || length(p,out[i-1])>.001);
}

// Split along all three sets of terrain edges. Interpolate UVs at each cut,
// so even a wide runway lies on the same triangles as world.height().
export function drape(poly, step, emit) {
  for (let axis=0;axis<3;axis++) {
    const values = poly.map(p => axis === 2 ? p[0]+p[1] : p[axis]);
    const cut = (1+Math.floor((Math.min(...values)+1e-6)/step))*step;
    if (Math.max(...values) <= cut+1e-6) continue;
    const left = [], right = [];
    for (let i=0;i<poly.length;i++) {
      const j = (i+1)%poly.length, a = values[i]-cut, b = values[j]-cut;
      if (a<=0) left.push(poly[i]);
      if (a>=0) right.push(poly[i]);
      if (a*b < 0) {
        const p = mix(poly[i],poly[j],a/(a-b));
        left.push(p); right.push(p);
      }
    }
    drape(left,step,emit); drape(right,step,emit);
    return;
  }
  emit(poly);
}

export function sections(line, fixed, runway) {
  const points = smoothLine(line,fixed), rows = [];
  let distance = 0;
  for (let i=0;i<points.length;i++) {
    const p = points[i], a = points[i-1] || p, b = points[i+1] || p;
    const l = length(a,p), r = length(p,b);
    distance += l;
    // Bisect adjacent normals; limit the miter at acute angles.
    let nx = (p[1]-a[1])/(l||1)+(b[1]-p[1])/(r||1);
    let nz = (a[0]-p[0])/(l||1)+(p[0]-b[0])/(r||1);
    const scale = l && r ? Math.max(.55,(nx*nx+nz*nz)/2) : 1;
    nx /= scale; nz /= scale;
    const joint = runway ? !l || !r : fixed.has(p.join());
    rows.push({ p, nx, nz, distance, joint });
  }
  return rows;
}
