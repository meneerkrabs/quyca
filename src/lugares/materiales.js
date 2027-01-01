import * as T from 'three';
export const materiales = {
  frente: () => new T.MeshLambertMaterial(),
  rotulo: (map) => new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
  paredes: ['#e3c6a3', '#bad9d4', '#f5edc8'],
  suelos: ['#b88058', '#77a3a4', '#c9b993'],
  luces: ['#fdf0cc', '#e5faff', '#ffce89'],
};
