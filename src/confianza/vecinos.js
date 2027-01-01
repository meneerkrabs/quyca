// Personajes ficticios de tres cuadras de San Andrés, en una sola región.
// Los barrios existen en la isla; las personas son inventadas y solo tienen nombre de pila o trato.
// El origen y el barrio son datos del personaje: la confianza nunca los lee.
// En cada cuadra, los tres primeros son los vecinos que acuden a un llamado; el resto se entera
// cuando la confianza alcanza el nivel de cuadra. `trabajo` y `descansa` son horas del día [desde, hasta);
// un turno que cruza la medianoche se escribe con desde mayor que hasta. `no` lista lo que cada
// persona rechaza por principio. Los valores de juego son propuestas de equilibrio.

export const COSAS = {
  mercado: 'llevar el mercado',
  techo: 'arreglar el techo',
  recado: 'hacer un recado',
  playa: 'recoger la playa',
  fiesta: 'preparar la fiesta',
};

export const COMUNIDADES = [
  {
    id: 'la-loma',
    nombre: 'La Loma',
    region: 'san-andres',
    personas: [
      { id: 'marta', nombre: 'doña Marta', origen: 'isleña', barrio: 'La Loma' },
      { id: 'jorge', nombre: 'don Jorge', origen: 'isleño', barrio: 'La Loma', trabajo: [19, 5], descansa: [5, 7] },
      { id: 'carmen', nombre: 'Carmen', origen: 'costeña', barrio: 'La Loma', trabajo: [8, 16], descansa: [16, 18] },
      { id: 'yolanda', nombre: 'Yolanda', origen: 'paisa', barrio: 'La Loma', no: ['fiesta'] },
      { id: 'milton', nombre: 'Milton', origen: 'isleño', barrio: 'La Loma', trabajo: [8, 16] },
      { id: 'shirley', nombre: 'Shirley', origen: 'isleña', barrio: 'La Loma', trabajo: [21, 7], descansa: [7, 9] },
    ],
  },
  {
    id: 'san-luis',
    nombre: 'San Luis',
    region: 'san-andres',
    personas: [
      { id: 'dunia', nombre: 'Dunia', origen: 'isleña', barrio: 'San Luis', trabajo: [8, 16], descansa: [16, 18] },
      { id: 'javier', nombre: 'Javier', origen: 'costeño', barrio: 'San Luis', no: ['playa'] },
      { id: 'kely', nombre: 'Kely', origen: 'isleña', barrio: 'San Luis', trabajo: [21, 7], descansa: [7, 9] },
      { id: 'alvaro', nombre: 'Álvaro', origen: 'paisa', barrio: 'San Luis', trabajo: [19, 5], descansa: [5, 7] },
      { id: 'miriam', nombre: 'Miriam', origen: 'isleña', barrio: 'San Luis' },
      { id: 'oscar', nombre: 'Óscar', origen: 'isleño', barrio: 'San Luis', trabajo: [8, 16] },
    ],
  },
  {
    id: 'north-end',
    nombre: 'North End',
    region: 'san-andres',
    personas: [
      { id: 'luz', nombre: 'Luz', origen: 'isleña', barrio: 'North End', trabajo: [8, 16] },
      { id: 'raul', nombre: 'Raúl', origen: 'costeño', barrio: 'North End' },
      { id: 'patricia', nombre: 'Patricia', origen: 'paisa', barrio: 'North End', no: ['fiesta', 'playa'] },
      { id: 'eduardo', nombre: 'Eduardo', origen: 'isleño', barrio: 'North End', trabajo: [19, 5], descansa: [5, 7] },
      { id: 'ines', nombre: 'Inés', origen: 'costeña', barrio: 'North End', trabajo: [8, 16], descansa: [16, 18] },
      { id: 'waldir', nombre: 'Waldir', origen: 'isleño', barrio: 'North End' },
    ],
  },
];
