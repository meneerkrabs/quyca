import * as T from 'three';
// Alles wat in de wereld geschreven staat is Spaans, ongeacht de taal van de bediening.
export function signs(t) {
  const names = {
    fruit: 'FRUTA FRESCA',
    coco: 'COCO FRÍO',
    cart: 'EMPANADAS',
    menu: 'JUGOS|Mora|Mango|Coco|Piña',
  };
  const materials = {};
  for (const id of [...Object.keys(names), 'signyield', 'signspeed', 'signschool', 'signarrow', 'signstop', 'signparada']) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const g = canvas.getContext('2d'),
      red = '#cf201d',
      black = '#151e22';
    g.translate(128, 128);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    function poly(n, r, a, color) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const v = (i * 2 * Math.PI) / n + a;
        g.lineTo(Math.cos(v) * r, Math.sin(v) * r);
      }
      g.closePath();
      g.fill();
    }
    function text(s, y, size, color = 'white') {
      g.fillStyle = color;
      g.font = `bold ${size}px sans-serif`;
      g.fillText(s, 0, y, 208);
    }
    if (names[id]) {
      g.fillStyle = id === 'menu' ? '#183e35' : '#103856';
      g.fillRect(-128, -128, 256, 256);
      g.strokeStyle = '#ffde83';
      g.lineWidth = 5;
      g.strokeRect(-122, -122, 244, 244);
      if (id === 'menu')
        names[id].split('|').forEach((s, i) => text(s, i * 42 - 84, 31, i < 1 ? '#ffde83' : 'white'));
      else text(names[id], 0, id === 'coco' ? 48 : 38);
    }
    if (id === 'signstop') {
      poly(8, 126, 0.393, red);
      poly(8, 120, 0.393, 'white');
      poly(8, 114, 0.393, red);
      text('PARE', 4, 68);
    }
    if (id === 'signyield') {
      g.translate(0, -26);
      poly(3, 147, Math.PI / 2, red);
      poly(3, 98, Math.PI / 2, 'white');
    }
    if (id === 'signspeed') {
      poly(64, 125, 0, red);
      poly(64, 101, 0, 'white');
      text('30', 6, 126, black);
    }
    if (id === 'signarrow') {
      g.fillStyle = black;
      g.fillRect(-127, -65, 254, 130);
      text('➜', 0, 159);
    }
    if (id === 'signparada') {
      g.fillStyle = '#1546a0';
      g.fillRect(-128, -128, 256, 256);
      g.fillStyle = 'white';
      g.fillRect(-82, -108, 164, 104);
      g.fillStyle = '#1546a0';
      for (const w of [-58, 14]) g.fillRect(w, -80, 70, 56);
      g.fillStyle = '#f4c21c';
      for (const x of [-56, 36]) {
        g.beginPath();
        g.arc(x, 14, 15, 0, Math.PI * 2);
        g.fill();
      }
      text('PARADA', 78, 56);
    }
    if (id === 'signschool') {
      poly(5, 123, -Math.PI / 2, black);
      poly(5, 116, -Math.PI / 2, '#dcf134');
      g.strokeStyle = black;
      g.lineWidth = 10;
      for (const x of [-24, 24]) {
        g.save();
        g.translate(x, 0);
        if (x > 0) g.scale(0.8, 0.8);
        poly(16, 14, 0, black);
        g.beginPath();
        g.moveTo(-18, 76);
        g.lineTo(4, 44);
        g.lineTo(16, 76);
        g.moveTo(3, 46);
        g.lineTo(0, 18);
        g.lineTo(-22, 37);
        g.moveTo(0, 18);
        g.lineTo(24, 32);
        g.stroke();
        g.restore();
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    materials[id] = new T.MeshLambertMaterial({ map, alphaTest: 0.45 });
    materials[id].name = t('Geschat bord', 'Letrero estimado');
  }
  return materials;
}
