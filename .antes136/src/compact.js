// Delta per as in decimeters. Alleen de distributiekopie verandert.
export function transform(json, pack) {
  function line(a, start = 0) {
    const prev = [0, 0];
    for (let i = start; i < a.length; i++) {
      const axis = i % 2;
      if (pack) {
        const n = Math.round(a[i] * 10);
        if (n / 10 !== a[i]) throw Error('Precisie');
        a[i] = n - prev[axis];
        prev[axis] = n;
      } else a[i] = (prev[axis] += a[i]) / 10;
    }
  }
  if (json.gebouwen) for (const b of json.gebouwen) line(b, 1);
  else {
    for (const l of json.land) line(l);
    for (const r of json.wegen) line(r.p);
    for (const a of json.vlakken) line(a.p);
    line(json.bomen);
  }
  if (pack) json.delta = 1;
  else delete json.delta;
  return json;
}
