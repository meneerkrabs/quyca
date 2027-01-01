// Funciones puras. La partida es solo la lista de pasos; lo demás se deriva de ella.
const cumple = (si, hecho) => Object.entries(si ?? {}).every(([k, v]) => v.includes(hecho[k] ?? '-'));

export const nueva = h => ({ version: h.version, pasos: [] });
export const guardar = partida => JSON.stringify(partida);

export function vista(h, partida) {
  const hecho = {};
  let dia = 0, n = 0, lineas = [];
  const decir = lista => lineas.push(...lista.filter(l => cumple(l.si, hecho))
    .map(({ si, ...l }) => ({ ...l, dia: h.dias[dia]?.id ?? null })));
  const opciones = () => h.dias[dia]?.decisiones[n].opciones.filter(o => cumple(o.si, hecho)) ?? [];
  const final = () => h.finales.find(f => cumple(f.si, hecho));
  const abrir = () => {
    const d = h.dias[dia];
    n = 0;
    decir(d ? [...d.entrada, ...d.decisiones[0].lineas] : [{ q: '', t: final().t }]);
  };

  abrir();
  for (const paso of partida.pasos) {
    const d = h.dias[dia];
    if (!d) throw new Error('La historia ya terminó');
    lineas = [];
    if (paso === 'omitir') {
      decir([{ q: '', t: d.resumen }]);
      dia++;
      abrir();
      continue;
    }
    const o = opciones().find(x => x.id === paso);
    if (!o) throw new Error(`Opción no disponible: ${paso}`);
    hecho[d.decisiones[n].id] = o.id;
    decir(o.r);
    if (d.decisiones[++n]) decir(d.decisiones[n].lineas);
    else {
      decir(d.cierre);
      dia++;
      abrir();
    }
  }

  const d = h.dias[dia];
  const actual = (d ?? h.dias.at(-1)).id;
  const mundo = Object.entries(h.mundo).filter(([, m]) => !m.dia || m.dia === actual)
    .map(([k, m]) => [k, m.estados.find(e => cumple(e.si, hecho)).v]);
  return {
    dia: d?.id ?? null, titulo: d?.titulo ?? 'Fin', retomar: d?.retomar ?? null,
    lineas, opciones: opciones().map(({ id, t }) => ({ id, t })),
    ambiente: d?.ambiente ?? [], mundo: Object.fromEntries(mundo),
    decisiones: hecho, final: d ? null : final().id,
  };
}

export function avanzar(h, partida, paso) {
  const siguiente = { ...partida, pasos: [...partida.pasos, paso] };
  vista(h, siguiente);
  return siguiente;
}

export function cargar(h, texto) {
  try {
    const { version, pasos } = JSON.parse(texto);
    if (version !== h.version || !Array.isArray(pasos) || !pasos.every(x => typeof x === 'string')) throw new Error('formato o versión');
    vista(h, { version, pasos });
    return { version, pasos };
  } catch (e) {
    throw new Error(`Partida no válida: ${e.message}`);
  }
}
