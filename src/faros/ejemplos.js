// Luces de un puerto imaginario: ejemplos ficticios para probar y enseñar el
// modelo. Los nombres, las posiciones y los caracteres no corresponden a
// ningún faro real. No sirven para navegar en la realidad.
//
// La costa ficticia va de este a oeste por z = 0, con la tierra al sur y el mar
// al norte. Los espigones cierran el puerto en x = -150 y x = 150 hasta
// z = -1500, y el canal de entrada sigue al norte por x = 0.
import { crearFaro } from './luz.js';

export const EJEMPLOS = Object.freeze([
  // Cabecera del espigón oeste: un destello blanco cada 4 s.
  { id: 'muelle-viejo', nombre: 'Faro del Muelle Viejo', x: -150, z: -1500, alcance: 12000, color: 'blanco',
    caracter: { tipo: 'destellos', grupo: 1, duracion: 0.6, periodo: 4 } },
  // Cabecera del espigón este: luz fija con dos eclipses cada 8 s.
  { id: 'entrada', nombre: 'Faro de la Entrada', x: 150, z: -1500, alcance: 15000, color: 'blanco',
    caracter: { tipo: 'ocultaciones', grupo: 2, duracion: 1, pausa: 1, periodo: 8 } },
  // Cabo al noreste: dos haces que dan la vuelta en 10 s; el sector rojo avisa del Bajo Sirí.
  { id: 'punta-norte', nombre: 'Faro de Punta Norte', x: 1200, z: -2400, alcance: 24000, color: 'blanco',
    caracter: { tipo: 'giratorio', periodo: 10, haces: 2, ancho: 4 },
    sectores: [{ desde: 215, hasta: 265, color: 'rojo' }, { desde: 265, hasta: 215, color: 'blanco' }] },
  // Cayo al oeste: dos destellos blancos cada 6 s.
  { id: 'cayo-siri', nombre: 'Faro del Cayo Sirí', x: -2200, z: -1500, alcance: 18000, color: 'blanco',
    caracter: { tipo: 'destellos', grupo: 2, duracion: 0.5, pausa: 1.5, periodo: 6 } },
  // Bajo poco profundo: luz roja isófase, media período encendida.
  { id: 'bajo-siri', nombre: 'Faro del Bajo Sirí', x: -1800, z: -800, alcance: 8000, color: 'rojo',
    caracter: { tipo: 'isofaso', periodo: 4 } },
  // Dentro del puerto: luz fija ámbar para los botes.
  { id: 'bahia', nombre: 'Faro Fijo de la Bahía', x: -60, z: -300, alcance: 6000, color: 'ambar',
    caracter: { tipo: 'fija' } },
  // Canal de entrada, entrando del mar rumbo sur: la roja queda a estribor y la verde a babor.
  { id: 'boya-roja', nombre: 'Boya roja del canal', x: -60, z: -1900, alcance: 4000, color: 'rojo', resplandor: 0.02,
    caracter: { tipo: 'destellos', grupo: 1, duracion: 0.3, periodo: 1 } },
  { id: 'boya-verde', nombre: 'Boya verde del canal', x: 60, z: -1900, alcance: 4000, color: 'verde', resplandor: 0.02,
    caracter: { tipo: 'destellos', grupo: 4, duracion: 0.25, pausa: 0.5, periodo: 6 } },
].map(crearFaro));
