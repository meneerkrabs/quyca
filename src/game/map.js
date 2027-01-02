export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Eén omgekeerde Dijkstra per bestemming. Extra punten beperken de sprong bij lange rechte wegen.
export function network(roads) {
  const nodes = new Map();
  function point(x, z) {
    const key = x + ',' + z;
    if (!nodes.has(key)) nodes.set(key, { x, z, incoming: [] });
    return nodes.get(key);
  }
  for (const road of roads) {
    if (['runway', 'taxiway', 'footway', 'path', 'pedestrian'].includes(road.kind)) continue;
    let a = point(...road.line[0]);
    for (const [x, z] of road.line.slice(1)) {
      const start = a,
        n = Math.ceil(distance(a, { x, z }) / 22);
      for (let i = 1; i <= n; i++) {
        const b = i === n ? point(x, z) : point(start.x + ((x - start.x) * i) / n, start.z + ((z - start.z) * i) / n);
        const sentido=road.sentido??road.oneway;
        if (sentido !== -1) b.incoming.push({node:a,road});
        if (!sentido || sentido === -1 || sentido === 'no') a.incoming.push({node:b,road});
        a = b;
      }
    }
  }
  function nearest(p) {
    let best,
      d = Infinity;
    for (const n of nodes.values()) {
      const l = (n.x - p.x) ** 2 + (n.z - p.z) ** 2;
      if (l < d) {
        d = l;
        best = n;
      }
    }
    return best;
  }
  let end;
  return (from, to, lanes=false) => {
    let dest = nearest(to);
    // Proyectar la parada sobre el tramo, no sobre una muestra a diez metros.
    if(lanes && dest) {
      let best=distance(dest,to), ends=[];
      for(const b of nodes.values()) for(const {node:a,road} of b.incoming) {
        const x=b.x-a.x,z=b.z-a.z;
        const u=((to.x-a.x)*x+(to.z-a.z)*z)/(x*x+z*z);
        if(!(u>0 && u<1)) continue;
        const q={x:a.x+u*x,z:a.z+u*z}, d=distance(q,to);
        if(d<best-1e-6) { best=d; ends=[]; dest={...q,incoming:ends}; }
        if(distance(dest,q)<1e-6) ends.push({node:a,road});
      }
    }
    if (!dest) return [];
    if (dest !== end) {
      end = dest;
      for (const n of nodes.values()) {
        n.cost = Infinity;
        n.next = null;
      }
      end.cost = 0;
      const open = new Set([end]);
      while (open.size) {
        let u;
        for (const n of open) if (!u || n.cost < u.cost) u = n;
        open.delete(u);
        for (const {node:v,road} of u.incoming) {
          const cost = u.cost + distance(u, v);
          if (cost < v.cost) {
            v.next = u;
            v.road = road;
            v.cost = cost;
            open.add(v);
          }
        }
      }
    }
    const result = [];
    const origin=nearest(from);
    if(lanes && origin===dest) {
      let best=Infinity, start;
      for(const {node,road} of dest.incoming) {
        const x=node.x-dest.x,z=node.z-dest.z;
        const u=((from.x-dest.x)*x+(from.z-dest.z)*z)/(x*x+z*z);
        if(!(u>0 && u<=1)) continue;
        const q={x:dest.x+x*u,z:dest.z+z*u,road}, d=distance(q,from);
        if(d<best && d<=road.width/2) { start=q; best=d; }
      }
      if(start) result.push(start);
    }
    for (let n = origin; n && isFinite(n.cost); n = n.next) result.push(lanes
      ? {x:n.x,z:n.z,road:n.road,crossing:n.incoming.length>2} : { x: n.x, z: n.z });
    return result;
  };
}
export function atlas(ctx, places) {
  const { THREE: T, scene, world, player: p } = ctx,
    plan = network(world.roads);
  const path = new Path2D(),
    coast = new Path2D();
  function trace(out, line) {
    out.moveTo(...line[0]);
    for (const xy of line) out.lineTo(...xy);
  }
  world.land.forEach((r) => trace(coast, r));
  world.roads.forEach((r) => trace(path, r.line));
  const stripe = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xff3874, side: T.DoubleSide }));
  scene.add(stripe);
  let last,
    goal,
    route = [];
  return function draw(canvas, target, big = false, water = [], zoom = 1, center = {x:400,z:0}) {
    if (goal !== target || !last || distance(p, last) > 10) {
      last = { ...p };
      goal = target;
      route = goal ? plan(p, goal) : [];
      const points = [];
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1],
          b = route[i],
          n = Math.ceil(distance(a, b) / 3);
        const scale = 0.16 / distance(a, b),
          dx = (b.z - a.z) * scale,
          dz = (a.x - b.x) * scale;
        function vertex(j, side) {
          const x = a.x + ((b.x - a.x) * j) / n + dx * side,
            z = a.z + ((b.z - a.z) * j) / n + dz * side;
          return new T.Vector3(x, world.height(x, z) + 0.21, z);
        }
        for (let j = 0; j < n; j++) {
          const l = vertex(j, 1),
            r = vertex(j, -1),
            ll = vertex(j + 1, 1),
            rr = vertex(j + 1, -1);
          points.push(l, r, ll, ll, r, rr);
        }
      }
      stripe.visible = points.length > 1;
      stripe.geometry.dispose();
      stripe.geometry = new T.BufferGeometry().setFromPoints(points);
    }
    const g = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height,
      k = big ? h * zoom / 14500 : w * zoom / 950;
    g.save();
    g.fillStyle = '#086586';
    g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    g.rotate(big ? 0 : p.yaw);
    g.scale(k, k);
    g.translate(big ? -center.x : -p.x, big ? -center.z : -p.z);
    g.fillStyle = '#184d47';
    g.fill(coast);
    g.strokeStyle = '#64e7ce';
    g.lineWidth = 3 / k;
    g.stroke(coast);
    g.lineWidth = (big ? 1 : 2) / k;
    g.strokeStyle = '#94b7ac';
    g.stroke(path);
    g.beginPath();
    for (const v of route) g.lineTo(v.x, v.z);
    g.strokeStyle = '#ff5284';
    g.lineWidth = 7 / k;
    g.stroke();
    function dot(v, c, r) {
      g.beginPath();
      g.arc(v.x, v.z, r / k, 0, 7);
      g.fillStyle = c;
      g.fill();
    }
    for (const v of places)
      dot(v, v.kind === 'amenity=restaurant' ? '#ffcd69' : '#fff', v.kind === 'amenity=restaurant' ? 4 : 7);
    for (const v of water) dot(v, v.color, 6);
    if (goal) {
      dot(goal, '#fff', 12);
      dot(goal, '#fa275c', 8);
    }
    const stop=ctx.drive?.auto?.endpoint;
    if(stop) { dot(stop,'#092633',8); dot(stop,'#ffdd59',5); }
    g.translate(p.x, p.z);
    g.rotate(-p.yaw);
    g.scale(1 / k, 1 / k);
    g.beginPath();
    g.moveTo(0, -17);
    g.lineTo(-12, 13);
    g.lineTo(0, 8);
    g.lineTo(12, 13);
    g.closePath();
    g.fillStyle = 'white';
    g.fill();
    g.strokeStyle = '#092633';
    g.lineWidth = 3;
    g.stroke();
    g.restore();
    return route;
  };
}