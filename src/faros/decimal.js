// Cuentas decimales exactas para los ritmos y los rumbos. Un número vale aquí
// lo que se escribe: 4.6 es 46/10, no el binario más próximo. Así 4.6 menos un
// período de 4 es 0.6 y cae justo en el borde, sin tolerancias.
//
// Las cuentas van en enteros grandes y solo el resultado vuelve a ser un
// número, redondeado hacia abajo: el mayor cuyo decimal no pasa del exacto. Por
// eso compararlo con un borde da lo mismo que comparar el valor exacto, y un
// resto nunca llega al módulo.

// valor = n · 10^e, con las cifras más cortas que identifican el número.
function leer(valor) {
  const [cifras, exponente] = valor.toExponential().split('e');
  const [entera, resto = ''] = cifras.split('.');
  return { n: BigInt(entera + resto), e: Number(exponente) - resto.length };
}

// Los mismos valores como enteros con un exponente común.
function igualar(...valores) {
  const leidos = valores.map(leer);
  const e = Math.min(...leidos.map(v => v.e));
  return { e, enteros: leidos.map(v => v.n * 10n ** BigInt(v.e - e)) };
}

// El número representable anterior a uno positivo.
function anterior(valor) {
  const numero = new Float64Array([valor]);
  new BigInt64Array(numero.buffer)[0] -= 1n;
  return numero[0];
}

// n · 10^e, no negativo, redondeado hacia abajo.
function escribir(n, e) {
  const cercano = Number(`${n}e${e}`);
  const v = leer(cercano);
  const comun = Math.min(v.e, e);
  const pasa = v.n * 10n ** BigInt(v.e - comun) > n * 10n ** BigInt(e - comun);
  return pasa ? anterior(cercano) : cercano;
}

// Resto de 0 incluido a `modulo` sin incluir, también con valores negativos.
export function resto(valor, modulo) {
  // Dentro de la primera vuelta no hay nada que restar; sumar 0 quita el signo de -0.
  if (valor >= 0 && valor < modulo) return valor + 0;
  const { e, enteros: [v, m] } = igualar(valor, modulo);
  return escribir(((v % m) + m) % m, e);
}

// Tramos de `duracion` separados por `pausa` desde 0, o null si no dejan
// tiempo libre al final del período.
export function repartir(grupo, duracion, pausa, periodo) {
  const { e, enteros: [d, p, total] } = igualar(duracion, pausa, periodo);
  const paso = d + p;
  if (BigInt(grupo - 1) * paso + d >= total) return null;
  return Array.from({ length: grupo }, (_, k) => {
    const inicio = BigInt(k) * paso;
    return [escribir(inicio, e), escribir(inicio + d, e)];
  });
}
