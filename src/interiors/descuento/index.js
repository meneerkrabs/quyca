// Formato «descuento» del interior compartido. Todo son archivos nuevos: no cambia
// modules/interiors.js, scene.js, rules.js ni tiendas.json. Para usarlo, interiors hace:
//   - en show(): si shop.tipo === 'descuento', añade superponer(shop) a la sala;
//   - en update(): libre(shop, x, z, plan, fila) en vez de clear(shop, x, z);
//   - en target(): objetivo(shop, active, fila, t, plan) para este tipo;
//   - en frame(): vecinos(shop, plan, fila) en vez de shop.clientes, fila.actualizar(dt, x, z)
//     y la línea fila.linea(t) en el panel de información;
//   - al salir: dispose de la sala ya libera el formato; después fila.cerrar().
// El pago, el recibo único y el consumo siguen siendo los de rules (checkout, consume).
export { local, plano, libre, objetivo, vecinos, fuentes, ALCANCE } from './plano.js';
export { cola } from './cola.js';
export { superponer } from './salon.js';
