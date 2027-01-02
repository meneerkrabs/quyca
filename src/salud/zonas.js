// Croquis propios de sectores bajos, no límites ni tasas municipales.
// Licencia MIT para el croquis. Solo se citan hechos del INS, sin redistribuir sus tablas.
// https://www.ins.gov.co/buscador-eventos/BoletinEpidemiologico/2026_Boletin_epidemiologico_semana_43.pdf
// https://wwwnc.cdc.gov/travel/destinations/traveler/none/colombia
// BES 43 de 2026: 69 314 casos, 68 562 no complicados. Participación en estos últimos,
// no probabilidad individual. Los seis departamentos son una selección para el piloto.
export const fuente = 'INS · BES 43/2026 · CDC < 1.700 m';
const sectores = [ // departamento, porcentaje, oeste, sur, este, norte
  ['Chocó',43,-77.32,4.96,-76.46,7.29],
  ['Antioquia',12.3,-75.62,7.22,-74.8,7.93],
  ['Córdoba',6.9,-76.21,7.95,-75.82,8.45],
  ['Guainía',5.2,-69.2,3.05,-67.95,3.93],
  ['Nariño',4.8,-78.83,1.56,-78.26,2.04],
  ['Risaralda',4.2,-76.2,5.18,-76.01,5.43],
];
export function zona(lon,lat,h) {
  if (!(h>=0 && h<1700)) return null;
  return sectores.find(([, ,o,s,e,n])=>lon>=o && lon<=e && lat>=s && lat<=n)?.[0] ?? null;
}
