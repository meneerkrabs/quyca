// Versión publicada de la capa nacional. En pruebas solo se usa si la dirección la pide.
export const URL_LUGARES = 'https://meneerkrabs.github.io/quyca-lugares/lugares/v1/';
export const FIRMA_LUGARES = '6b93580ecf179f2c1b0a40f321f544aec4bde947177089291baaad5b44bae6bb';
export const raizLugares = (q) => q.get('lugares') ?? (q.has('test') ? '' : URL_LUGARES);
