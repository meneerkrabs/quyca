// Grafische niveaus. Alleen uiterlijk: spelregels en botsingen mogen hier nooit van afhangen.
export const levels = {
  basico: { pixelRatio: 1, minRatio: 0.6, water: 0, view: 0.7, crowd: 0.6, antialias: false, shadows: false },
  medio: { pixelRatio: 1.25, minRatio: 0.75, water: 1, view: 1, crowd: 1, antialias: false, shadows: false },
  alto: { pixelRatio: 1.75, minRatio: 1, water: 2, view: 1.25, crowd: 1, antialias: false, shadows: false },
  escritorio: { pixelRatio: 2, minRatio: 1, water: 2, view: 1.25, crowd: 1, antialias: true, shadows: true },
};
export const makeGfx = (level) => ({ level, ...levels[level] });
