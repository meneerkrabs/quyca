const JUEGO = 'https://github.com/meneerkrabs/quyca/issues/new';
const MAPA = 'https://www.openstreetmap.org/fixthemap';

export function opcionesReporte(t, texto, boton, abrir = (...args) => window.open(...args)) {
  texto(t(
    'Meld spelgedrag bij Quyca. Meld een ontbrekende of verkeerd getekende plek op de echte kaart alleen bij OpenStreetMap als je die hebt gecontroleerd.',
    'Si el problema está en el juego, repórtalo a Quyca. Si falta algo en el mapa real o está mal ubicado, avisa a OpenStreetMap solo si lo has comprobado.',
  ));
  texto(t(
    'Beide openen een apart tabblad. Quyca stuurt niets mee. Lees je openbare melding na en laat privégegevens weg.',
    'Las dos opciones abren otra pestaña. Quyca no envía datos. Revisa tu reporte público y no incluyas datos personales.',
  ));
  const destino = (url) => () => { abrir(url, '_blank', 'noopener,noreferrer'); };
  boton(t('Fout in het spel', 'Error en el juego'), destino(JUEGO));
  boton(t('Fout op de echte kaart', 'Error en el mapa real'), destino(MAPA));
}
