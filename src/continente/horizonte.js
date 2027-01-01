// Perfil angular de los Cerros Orientales a partir de la tesela ya residente.
// R: cresta, G: primer plano, B: relieve urbano próximo. No se exagera la pendiente.
export function panorama(altura, X, Z, y) {
  const datos = new Uint8Array(1024 * 4);
  for (let i = 0; i < 1024; i++) {
    const ang = ((i - 512) * Math.PI) / 1024,
      u = Math.cos(ang),
      v = Math.sin(ang);
    for (let r = 1200; r <= 10500; r += 30) {
      const cota = altura(X + r * u, Z + r * v);
      if (!Number.isFinite(cota)) break;
      const h = Math.min(255, Math.round((1600 * (cota - y)) / r));
      for (let j = 0; j < 3; j++)
        if (r <= [10500, 6200, 3850][j] && h > datos[4 * i + j]) datos[4 * i + j] = h;
    }
    datos[i * 4 + 3] = 255;
  }
  return datos;
}
// Proyectar las huellas una vez en el trabajador. El nivel desconocido se estima en dos pisos.
export function silueta(casas, altura, X, Z, y) {
  const perfil = new Uint8Array(1024);
  for (const { ring, levels } of casas) {
    const [x, z] = ring[0],
      dx = x - X,
      dz = z - Z;
    if (dx <= 0) continue;
    const r = Math.hypot(dx, dz);
    if (r < 850 || r > 5800) continue;
    let min = 1023,
      max = 0;
    for (const [u, v] of ring) {
      const i = Math.round(512 + (1024 * Math.atan2(v - Z, u - X)) / Math.PI);
      min = Math.min(min, i);
      max = Math.max(max, i);
    }
    const h = Math.min(255, Math.round((1600 * (altura(x, z) - y + 3 * (levels || 2))) / r));
    for (let i = Math.max(0, min); i <= Math.min(max, 1023); i++) perfil[i] = Math.max(perfil[i], h);
  }
  return perfil;
}
