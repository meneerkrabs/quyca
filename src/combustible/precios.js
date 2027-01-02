// COP por galón, 2027-01-01. Referencias de ciudad, no tarifas de establecimientos.
// https://creg.gov.co/publicaciones/15565/precios-de-combustibles-liquidos/
// Cúcuta: la página de CREG indica 9.486; se conserva el valor solicitado de la tabla de prensa:
// https://colombia.com/actualidad/economia/precio-de-la-gasolina-en-enero-de-2027-que-ciudad-paga-mas-618933
const ciudades = [
  ['Bogotá',18101,11944,-74.07,4.61], ['Medellín',18019,11973,-75.57,6.24],
  ['Cali',18111,12100,-76.53,3.45], ['Barranquilla',17724,11610,-74.79,10.98],
  ['Cartagena',17679,11574,-75.5,10.4], ['Montería',17929,11824,-75.88,8.75],
  ['Bucaramanga',17850,11686,-73.12,7.12], ['Villavicencio',18201,12044,-73.63,4.14],
  ['Pereira',18046,12037,-75.69,4.81], ['Manizales',18074,12022,-75.51,5.07],
  ['Ibagué',18012,11936,-75.23,4.44], ['Pasto',14219,10858,-77.28,1.21],
  ['Cúcuta',14570,9800,-72.5,7.89],
];
export function precio(municipio,x,z) {
  const ciudad = municipio.startsWith('Bogotá Distrito') ? 'Bogotá' :
    municipio === 'Cartagena de Indias' ? 'Cartagena' : municipio;
  const exacta = ciudades.find(c=>c[0]===ciudad);
  const distancia = c=>Math.hypot(x-(81.9+c[3])*110585.9,z-(13.5-c[4])*111195.1);
  const [referencia,corriente,acpm] = exacta || ciudades.slice(0,-2).sort((a,b)=>distancia(a)-distancia(b))[0];
  return {referencia,corriente,acpm,extra:Math.round(corriente*1.3),estimado:!exacta};
}
