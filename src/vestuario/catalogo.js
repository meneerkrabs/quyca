// Ropa del juego por lugar y actividad. Son decisiones del juego a partir de prendas comunes en cada
// región; no describen a nadie real, no llevan insignias y no incluyen trajes típicos (esos quedan para fiestas).
// Cada plantilla es una combinación completa. `arriba` o `abajo` es null cuando la prenda es una sola pieza
// (un vestido, un overol) o cuando se va sin camisa. Los colores se eligen aparte en model.js.

export const LUGARES = ['san-andres', 'bogota', 'medellin', 'costa-caribe', 'eje-cafetero'];
export const ACTIVIDADES = ['pasear', 'trabajar', 'estudiar', 'deporte', 'playa', 'baile'];

// Uso de la ropa según la actividad. La actividad `playa` solo da ropa de playa cerca de la arena;
// lejos de ella es ropa de ciudad.
export const USOS = { pasear: 'ciudad', estudiar: 'ciudad', trabajar: 'trabajo', deporte: 'deporte', baile: 'baile', playa: 'ciudad' };

// `costa`: hay playa de mar. `lluvia`: prenda que se pone encima cuando llueve (null si solo se usa paraguas).
// `paraguas`: probabilidad de llevar paraguas bajo la lluvia.
export const REGION = {
  'san-andres': { costa: true, lluvia: null, paraguas: 0.6 },
  bogota: { costa: false, lluvia: 'impermeable', paraguas: 0.5 },
  medellin: { costa: false, lluvia: 'chaqueta ligera', paraguas: 0.5 },
  'costa-caribe': { costa: true, lluvia: null, paraguas: 0.6 },
  'eje-cafetero': { costa: false, lluvia: 'impermeable', paraguas: 0.5 },
};

// Ropa de playa, compartida por las dos regiones con costa. Solo se usa cerca de la arena y sin lluvia.
export const PLAYA = [
  { arriba: 'vestido de baño', abajo: null, calzado: 'chanclas', encima: null, accesorios: ['gafas de sol'] },
  { arriba: null, abajo: 'banador', calzado: 'chanclas', encima: null, accesorios: ['sombrero'] },
  { arriba: 'vestido de baño', abajo: null, calzado: 'sandalias', encima: null, accesorios: [] },
  { arriba: null, abajo: 'banador', calzado: 'chanclas', encima: null, accesorios: ['gafas de sol'] },
];

// Caminar, trabajar, estudiar, hacer deporte y bailar en cada lugar, sin lluvia.
export const ROPA = {
  'san-andres': {
    pasear: [
      { arriba: 'camiseta', abajo: 'pantaloneta', calzado: 'chanclas', encima: null, accesorios: [] },
      { arriba: 'camisa suelta', abajo: 'pantaloneta', calzado: 'chanclas', encima: null, accesorios: ['gafas de sol'] },
      { arriba: 'vestido ligero', abajo: null, calzado: 'sandalias', encima: null, accesorios: [] },
      { arriba: 'camiseta', abajo: 'bermuda', calzado: 'sandalias', encima: null, accesorios: ['gafas de sol'] },
    ],
    trabajar: [
      { arriba: 'camisa de trabajo', abajo: 'pantaloneta', calzado: 'zapatos', encima: null, accesorios: [] },
      { arriba: 'camiseta', abajo: 'pantaloneta', calzado: 'zapatos', encima: null, accesorios: ['delantal'] },
      { arriba: 'overol', abajo: null, calzado: 'botas', encima: null, accesorios: [] },
    ],
    estudiar: [
      { arriba: 'camiseta', abajo: 'pantaloneta', calzado: 'chanclas', encima: null, accesorios: ['morral'] },
      { arriba: 'camisa suelta', abajo: 'pantaloneta', calzado: 'zapatos', encima: null, accesorios: ['morral'] },
    ],
    deporte: [
      { arriba: 'camiseta deportiva', abajo: 'pantaloneta', calzado: 'tenis', encima: null, accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'sudadera', calzado: 'tenis', encima: null, accesorios: [] },
    ],
    baile: [
      { arriba: 'camisa suelta', abajo: 'pantaloneta', calzado: 'sandalias', encima: null, accesorios: [] },
      { arriba: 'vestido ligero', abajo: null, calzado: 'sandalias', encima: null, accesorios: [] },
    ],
  },
  bogota: {
    pasear: [
      { arriba: 'camiseta', abajo: 'jean', calzado: 'zapatos', encima: 'saco', accesorios: [] },
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'chaqueta', accesorios: ['bufanda'] },
      { arriba: 'polo', abajo: 'jean', calzado: 'tenis', encima: 'chaqueta', accesorios: ['morral'] },
      { arriba: 'camiseta', abajo: 'jean', calzado: 'botas', encima: 'saco', accesorios: ['bufanda', 'morral'] },
      { arriba: 'camisa', abajo: 'jean', calzado: 'tenis', encima: 'saco', accesorios: [] },
    ],
    trabajar: [
      { arriba: 'camisa de trabajo', abajo: 'jean', calzado: 'botas', encima: 'saco', accesorios: [] },
      { arriba: 'overol', abajo: null, calzado: 'botas', encima: 'chaqueta', accesorios: [] },
      { arriba: 'camiseta', abajo: 'jean', calzado: 'zapatos', encima: 'chaqueta', accesorios: ['delantal'] },
    ],
    estudiar: [
      { arriba: 'camiseta', abajo: 'jean', calzado: 'tenis', encima: 'saco', accesorios: ['morral'] },
      { arriba: 'polo', abajo: 'jean', calzado: 'zapatos', encima: 'chaqueta', accesorios: ['morral'] },
    ],
    deporte: [
      { arriba: 'camiseta deportiva', abajo: 'sudadera', calzado: 'tenis', encima: 'chaqueta ligera', accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'pantaloneta', calzado: 'tenis', encima: 'saco', accesorios: [] },
    ],
    baile: [
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'saco', accesorios: [] },
      { arriba: 'vestido', abajo: null, calzado: 'zapatos', encima: 'saco', accesorios: [] },
    ],
  },
  medellin: {
    pasear: [
      { arriba: 'polo', abajo: 'jean', calzado: 'tenis', encima: null, accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'jean', calzado: 'tenis', encima: 'chaqueta ligera', accesorios: [] },
      { arriba: 'camiseta', abajo: 'jean', calzado: 'zapatos', encima: null, accesorios: [] },
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'chaqueta ligera', accesorios: [] },
    ],
    trabajar: [
      { arriba: 'camisa de trabajo', abajo: 'jean', calzado: 'botas', encima: null, accesorios: [] },
      { arriba: 'overol', abajo: null, calzado: 'botas', encima: 'chaqueta ligera', accesorios: [] },
      { arriba: 'polo', abajo: 'jean', calzado: 'zapatos', encima: null, accesorios: ['delantal'] },
    ],
    estudiar: [
      { arriba: 'camiseta', abajo: 'jean', calzado: 'tenis', encima: null, accesorios: ['morral'] },
      { arriba: 'camiseta deportiva', abajo: 'jean', calzado: 'tenis', encima: 'chaqueta ligera', accesorios: ['morral'] },
    ],
    deporte: [
      { arriba: 'camiseta deportiva', abajo: 'sudadera', calzado: 'tenis', encima: 'chaqueta ligera', accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'pantaloneta', calzado: 'tenis', encima: null, accesorios: [] },
    ],
    baile: [
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'chaqueta ligera', accesorios: [] },
      { arriba: 'vestido', abajo: null, calzado: 'zapatos', encima: null, accesorios: [] },
    ],
  },
  'costa-caribe': {
    pasear: [
      { arriba: 'camisa estampada', abajo: 'bermuda', calzado: 'sandalias', encima: null, accesorios: ['gorra'] },
      { arriba: 'camisa estampada', abajo: 'bermuda', calzado: 'chanclas', encima: null, accesorios: [] },
      { arriba: 'vestido suelto', abajo: null, calzado: 'sandalias', encima: null, accesorios: [] },
      { arriba: 'camiseta', abajo: 'bermuda', calzado: 'tenis', encima: null, accesorios: ['gorra'] },
    ],
    trabajar: [
      { arriba: 'camisa de trabajo', abajo: 'pantaloneta', calzado: 'zapatos', encima: null, accesorios: [] },
      { arriba: 'camiseta', abajo: 'bermuda', calzado: 'zapatos', encima: null, accesorios: ['delantal'] },
      { arriba: 'overol', abajo: null, calzado: 'botas', encima: null, accesorios: [] },
    ],
    estudiar: [
      { arriba: 'camiseta', abajo: 'bermuda', calzado: 'tenis', encima: null, accesorios: ['morral'] },
      { arriba: 'polo', abajo: 'bermuda', calzado: 'zapatos', encima: null, accesorios: ['morral'] },
    ],
    deporte: [
      { arriba: 'camiseta deportiva', abajo: 'pantaloneta', calzado: 'tenis', encima: null, accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'sudadera', calzado: 'tenis', encima: null, accesorios: [] },
    ],
    baile: [
      { arriba: 'camisa estampada', abajo: 'bermuda', calzado: 'zapatos', encima: null, accesorios: [] },
      { arriba: 'vestido suelto', abajo: null, calzado: 'sandalias', encima: null, accesorios: [] },
    ],
  },
  'eje-cafetero': {
    pasear: [
      { arriba: 'camisa', abajo: 'jean', calzado: 'botas', encima: 'saco', accesorios: [] },
      { arriba: 'camiseta', abajo: 'jean', calzado: 'zapatos', encima: 'saco', accesorios: [] },
      { arriba: 'camisa de trabajo', abajo: 'jean', calzado: 'botas', encima: 'saco', accesorios: [] },
      { arriba: 'camisa', abajo: 'jean', calzado: 'tenis', encima: 'saco', accesorios: ['morral'] },
    ],
    trabajar: [
      { arriba: 'overol', abajo: null, calzado: 'botas', encima: 'saco', accesorios: [] },
      { arriba: 'camisa de trabajo', abajo: 'jean', calzado: 'botas', encima: 'saco', accesorios: ['delantal'] },
    ],
    estudiar: [
      { arriba: 'camiseta', abajo: 'jean', calzado: 'tenis', encima: 'saco', accesorios: ['morral'] },
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'saco', accesorios: ['morral'] },
    ],
    deporte: [
      { arriba: 'camiseta deportiva', abajo: 'sudadera', calzado: 'tenis', encima: 'saco', accesorios: [] },
      { arriba: 'camiseta deportiva', abajo: 'pantaloneta', calzado: 'tenis', encima: null, accesorios: [] },
    ],
    baile: [
      { arriba: 'camisa', abajo: 'jean', calzado: 'zapatos', encima: 'saco', accesorios: [] },
      { arriba: 'vestido', abajo: null, calzado: 'zapatos', encima: 'saco', accesorios: [] },
    ],
  },
};
