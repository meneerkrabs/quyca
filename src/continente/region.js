// Aproximaciones geográficas, independientes de la tesela y de la calidad gráfica.
export function region(x, z, h) {
  const lon = x / 110585.9 - 81.9,
    lat = 13.5 - z / 111195.1;
  const cerca = (a, b, r) => Math.hypot(lon - a, lat - b) < r;
  if (cerca(-73.525, 5.633, 0.12) || cerca(-76.606, 2.441, 0.18)) return 'cal';
  if (cerca(-75.568, 6.248, 0.32)) return 'valle';
  if (lon > -76.15 && lon < -75.35 && lat > 4.2 && lat < 5.45 && h > 850) return 'cafe';
  if (lat < 1.8 && lon > -76.9 && h < 750) return 'selva';
  if (lat > 8 && h < 800) return 'caribe';
  return h > 1500 ? 'ladrillo' : 'mixto';
}
export function adaptar(s, z) {
  const alto = s.floor;
  // Poner el umbral en la calle. Si la ladera tapa la planta, conservar el volumen superior.
  s.floor = Math.min(alto, s.ground + 0.42);
  if (alto - s.floor > 1.8) s.levels += Math.ceil((alto - s.floor - 1.8) / 3.3);
  if (s.kind === 'shed' && s.levels === 1) return;
  s.kind = z === 'selva' || z === 'cafe' || (z === 'caribe' && s.levels <= 2) ? 'wood' : 'concrete';
  if (z === 'valle' && s.area > 450 && s.levels <= 2 && s.id % 4 === 0 && !s.conPisos)
    s.levels = 5 + (s.id % 7);
  s.rise =
    s.outline.length === 4 && s.levels <= 3 && ['cal', 'cafe', 'selva', 'caribe'].includes(z)
      ? Math.min(1.7, Math.sqrt(s.area) * 0.13)
      : 0;
}
// Colores lineales de los vértices. Conservar las diferencias de tono entre vecinos.
export function pintar(a, z) {
  const c = a.color.array;
  for (let i = 0; i < c.length; i += 3) {
    const tipo = a.surface?.array[i / 3] % 8,
      techo = tipo === 5 || a.normal.array[i + 1] > 65;
    const tono = 0.8 + (0.2 * c[i]) / 255;
    let rgb;
    if (z === 'cal' || z === 'cafe')
      rgb = techo ? [148, 42, 18] : z === 'cafe' && tipo === 0 ? [12, 84, 62] : [248, 241, 217];
    if (z === 'selva') rgb = techo ? [116, 134, 137] : [132, 68, 30];
    if ((z === 'ladrillo' || z === 'valle') && !techo) rgb = [149, 43 + c[i + 1] * 0.09, 24];
    if (rgb) for (let k = 0; k < 3; k++) c[i + k] = rgb[k] * tono;
  }
}
