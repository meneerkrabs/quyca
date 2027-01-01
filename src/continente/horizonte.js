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
